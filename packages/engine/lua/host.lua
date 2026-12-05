-- POETool engine host
--
-- Boots Path of Building PoE2 headless on either native LuaJIT (the runtime PoB ships
-- with, used as the reference) or Lua 5.2 compiled to WebAssembly (what the app uses).
-- Must run with the working directory set to PoB2's src/ folder.
--
-- PoB2's own HeadlessWrapper.lua (MIT, (c) David Gowor and PoB contributors) is loaded
-- unchanged; this file only adds runtime shims before it and an API after it.
-- Never patch PoB code here: differences between runtimes are fixed in the shims.

local isLuaJIT = type(jit) == "table" and type(jit.version) == "string"
POETOOL_RUNTIME = isLuaJIT and jit.version or _VERSION

package.path = "../runtime/lua/?.lua;../runtime/lua/?/init.lua;" .. package.path

---------------------------------------------------------------------------
-- LuaJIT compatibility shims for plain Lua 5.2
---------------------------------------------------------------------------
if not isLuaJIT then
	jit = {
		version = _VERSION, arch = "wasm32", os = "Emscripten",
		opt = { start = function() end },
		on = function() end, off = function() end, flush = function() end,
		status = function() return false end,
	}
	package.loaded.jit = jit
end

if not isLuaJIT then
	-- Lua 5.2 returns (thread, true) in the main thread; LuaJIT/5.1 return nil.
	-- PoB uses coroutine.running() to decide whether it may yield.
	local running = coroutine.running
	coroutine.running = function()
		local co, isMain = running()
		if isMain then return nil end
		return co
	end
end

-- The standalone interpreter defines `arg`; an embedded Lua state does not.
if arg == nil then
	arg = { [0] = "host.lua" }
end

if not setfenv then
	-- Lua 5.2 replaced function environments with an environment upvalue. Our runtime
	-- names it "(env)" (see native/patch-lua.py) so `_ENV` stays an ordinary name, as in LuaJIT.
	function setfenv(fn, env)
		local i = 1
		while true do
			local name = debug.getupvalue(fn, i)
			if name == "(env)" or name == "_ENV" then
				debug.upvaluejoin(fn, i, function() return env end, 1)
				break
			elseif not name then
				break
			end
			i = i + 1
		end
		return fn
	end
end

---------------------------------------------------------------------------
-- Boot PoB2
---------------------------------------------------------------------------
dofile("HeadlessWrapper.lua")

if not build then
	error("PoB failed to start: " .. tostring(launch and launch.promptMsg))
end

-- Real compression when the host provides it (WebAssembly build links zlib).
do
	local ok, pobhost = pcall(require, "pobhost")
	if ok and type(pobhost) == "table" then
		Inflate = pobhost.inflate
		Deflate = pobhost.deflate
	end
end

---------------------------------------------------------------------------
-- Deterministic JSON (sorted keys, full-precision numbers) for parity diffs
---------------------------------------------------------------------------
local format, concat, sort = string.format, table.concat, table.sort

local escapes = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
local function quote(s)
	return '"' .. s:gsub('[%c"\\]', function(c)
		return escapes[c] or format("\\u%04x", c:byte())
	end) .. '"'
end

local function encodeNumber(v)
	if v ~= v then return '"nan"' end
	if v == math.huge then return '"inf"' end
	if v == -math.huge then return '"-inf"' end
	return format("%.17g", v)
end

local encode
function encode(v)
	local t = type(v)
	if t == "number" then return encodeNumber(v)
	elseif t == "string" then return quote(v)
	elseif t == "boolean" then return tostring(v)
	elseif t == "table" then
		local keys = { }
		for k in pairs(v) do keys[#keys + 1] = tostring(k) end
		sort(keys)
		local parts = { }
		for i, k in ipairs(keys) do
			local val = v[k]
			if val == nil then val = v[tonumber(k)] end
			parts[i] = quote(k) .. ":" .. encode(val)
		end
		return "{" .. concat(parts, ",") .. "}"
	end
	return "null"
end

-- Flattens nested output tables into "a.b.c" keys, keeping only scalars.
local function flatten(src, prefix, dst, depth, seen)
	if depth > 4 or seen[src] then return end
	seen[src] = true
	for k, v in pairs(src) do
		local key = prefix .. tostring(k)
		local t = type(v)
		if t == "number" or t == "string" or t == "boolean" then
			dst[key] = v
		elseif t == "table" then
			flatten(v, key .. ".", dst, depth + 1, seen)
		end
	end
end

---------------------------------------------------------------------------
-- API (everything is string in, string out)
---------------------------------------------------------------------------
poetool = { }

function poetool.info()
	return encode({
		runtime = POETOOL_RUNTIME,
		pobVersion = launch.versionNumber,
		treeVersion = build.spec and build.spec.treeVersion or nil,
	})
end

function poetool.new_build()
	newBuild()
	return "ok"
end

-- The loaded build's XML, kept for poetool.missing().
local loadedXml

function poetool.load_xml(xml)
	loadedXml = nil
	loadBuildFromXML(xml, "POETool")
	loadedXml = xml
	return "ok"
end

-- Loads a PoB build code (base64url of zlib-compressed XML), decoded exactly as PoB's import tab does.
function poetool.load_code(code)
	code = code:gsub("%s", "")
	local xml = Inflate(common.base64.decode(code:gsub("-", "+"):gsub("_", "/")))
	if not xml or xml == "" then error("Not a valid Path of Building code") end
	-- PoB reports invalid documents in a desktop popup rather than throwing.
	-- Reject them here before they can replace a build in the headless app.
	local document, parseError = common.xml.ParseXML(xml)
	local root = document and document[1]
	local hasBuild = false
	if not parseError and root and root.elem == "PathOfBuilding2" then
		for _, section in ipairs(root) do
			if type(section) == "table" then
				if section.elem == "Build" then
					hasBuild = true
				elseif section.elem == "Tree" then
					for _, spec in ipairs(section) do
						if type(spec) == "table" and spec.elem == "Spec" then
							local version = spec.attrib.treeVersion
							if version and not treeVersions[version] then
								error("POETOOL_UNSUPPORTED_TREE", 0)
							end
						end
					end
				end
			end
		end
	end
	if hasBuild then return poetool.load_xml(xml) end
	error("Invalid Path of Building XML")
end

-- Output keys that hold references to game objects rather than calculated values.
-- Req*Item names the item/gem with the highest attribute requirement; on ties PoB picks
-- by pairs() order, which is randomised per run on both LuaJIT and Lua 5.2, so even
-- native PoB is not deterministic here. The requirement numbers themselves (ReqStr...) stay.
local referenceKeys = { ReqStrItem = true, ReqDexItem = true, ReqIntItem = true }

function poetool.output()
	local flat = { }
	local values = { }
	for k, v in pairs(build.calcsTab.mainOutput) do
		if not referenceKeys[k] then values[k] = v end
	end
	flatten(values, "", flat, 1, { })
	return encode(flat)
end

function poetool.export_xml()
	return build:SaveDB("code")
end

function poetool.export_code()
	return (common.base64.encode(Deflate(build:SaveDB("code"))):gsub("+", "-"):gsub("/", "_"))
end

local SUMMARY_KEYS = { "CombinedDPS", "TotalDPS", "FullDPS", "Life", "EnergyShield", "Mana", "Spirit", "TotalEHP",
	"Armour", "Evasion", "FireResist", "ColdResist", "LightningResist", "ChaosResist",
	"MissingFireResist", "MissingColdResist", "MissingLightningResist", "MissingChaosResist" }

local function headlineStats(out)
	local stats = { }
	for _, key in ipairs(SUMMARY_KEYS) do stats[key] = out[key] end
	return stats
end

-- Headline numbers and identity of the loaded build.
function poetool.summary()
	local out = build.calcsTab.mainOutput
	local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	local skillName = mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.grantedEffect.name or nil
	return encode({
		className = build.spec.curClassName,
		ascendancy = build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = skillName,
		treeVersion = build.spec.treeVersion,
		stats = headlineStats(out),
	})
end

-- JSON with real arrays for sequences (the parity encoder above writes every table as an object).
local function toJson(v)
	if type(v) ~= "table" then return encode(v) end
	if next(v) == nil then return "[]" end
	if #v > 0 then
		local parts = { }
		for i = 1, #v do parts[i] = toJson(v[i]) end
		return "[" .. concat(parts, ",") .. "]"
	end
	local keys = { }
	for k in pairs(v) do keys[#keys + 1] = tostring(k) end
	sort(keys)
	local parts = { }
	for i, k in ipairs(keys) do parts[i] = quote(k) .. ":" .. toJson(v[k]) end
	return "{" .. concat(parts, ",") .. "}"
end

-- A mod line as the item tooltip shows it, without PoB's colour codes.
local function plainModLine(modLine, item)
	if modLine.variantList and item.variant and not modLine.variantList[item.variant] then return nil end
	local ok, line = pcall(itemLib.formatModLine, modLine)
	if not ok or type(line) ~= "string" then return nil end
	line = line:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):gsub("\n", " ")
	if line == "" then return nil end
	return line
end

-- Equipped gear and skill gems, for the gear/skills views and build-to-build differences.
-- Read-only: walks PoB's item and skill tabs, never changes the build.
function poetool.details()
	local gear = { }
	local itemsTab = build.itemsTab
	for _, slot in ipairs(itemsTab.orderedSlots) do
		local name = slot.slotName
		local skip = slot.nodeId or name:find("Swap") or name:find("Jewel") or name:find("Socket") or name:find("Flask") or name:find("Charm")
		local item = not skip and slot.selItemId and slot.selItemId ~= 0 and itemsTab.items[slot.selItemId]
		if item then
			local mods = { }
			for _, list in ipairs({ item.implicitModLines or { }, item.explicitModLines or { } }) do
				for _, modLine in ipairs(list) do
					local line = plainModLine(modLine, item)
					if line then mods[#mods + 1] = line end
				end
			end
			gear[#gear + 1] = {
				slot = name,
				name = item.title or item.name or "?",
				base = item.baseName or item.name or "?",
				rarity = item.rarity or "NORMAL",
				mods = mods,
			}
		end
	end

	local skills = { }
	local skillsTab = build.skillsTab
	for index, group in ipairs(skillsTab.socketGroupList or { }) do
		local active, supports = nil, { }
		for _, gem in ipairs(group.gemList or { }) do
			local gemData = gem.gemData
			if gemData and gemData.name and gem.enabled ~= false then
				local granted = gemData.grantedEffect
				if (granted and granted.support) or (gemData.tags and gemData.tags.support) then
					supports[#supports + 1] = gemData.name
				elseif not active then
					active = gemData.name
				end
			end
		end
		if active then
			skills[#skills + 1] = {
				group = index,
				skill = active,
				supports = supports,
				main = index == build.mainSocketGroup,
				enabled = group.enabled ~= false,
			}
		end
	end

	return toJson({ gear = gear, skills = skills })
end

-- AI advice ---------------------------------------------------------------------------------
-- advice_context lists real options for the loaded build (passives within reach, supports that
-- work with the main skill), so suggestions are picked from PoB's data rather than invented.
-- whatif measures one change with PoB's own calculator. Neither leaves the build changed.

local dkjson = require("dkjson")

local function trim(s)
	return (tostring(s or ""):gsub("^%s+", ""):gsub("%s+$", ""))
end

local function mainSocketGroup()
	local list = build.skillsTab.socketGroupList or { }
	return list[build.mainSocketGroup] or list[1]
end

local function activeGemName(group)
	for _, gem in ipairs(group.gemList or { }) do
		local data = gem.gemData
		if data and data.name and not ((data.grantedEffect and data.grantedEffect.support) or (data.tags and data.tags.support)) then
			return data.name
		end
	end
end

local function findGroup(skill)
	local want = trim(skill):lower()
	if want ~= "" then
		for _, group in ipairs(build.skillsTab.socketGroupList or { }) do
			local name = activeGemName(group)
			if name and name:lower() == want then return group end
		end
	end
	return mainSocketGroup()
end

local function isSupport(gemData)
	return gemData and ((gemData.grantedEffect and gemData.grantedEffect.support) or (gemData.tags and gemData.tags.support)) and true or false
end

-- Gem by its name as players write it: case-insensitive, with or without a trailing "Support".
local function findGem(name)
	local want = trim(name):lower()
	local bare = want:gsub("%s+support$", "")
	for gemId, gem in pairs(build.data.gems) do
		local n = gem.name and gem.name:lower()
		if n == want or n == bare or (n and n:gsub("%s+support$", "") == bare) then return gemId, gem end
	end
end

-- A passive by id or by name (main tree first, then the build's own ascendancy).
local function findNode(ref)
	local nodes = build.spec.nodes
	local id = tonumber(ref)
	if id and nodes[id] then return nodes[id] end
	local want = trim(ref):lower()
	local asc = build.spec.curAscendClassName
	local fallback
	for _, node in pairs(nodes) do
		if node.dn and node.dn:lower() == want and node.type ~= "Mastery" then
			if not node.ascendancyName then return node end
			if node.ascendancyName == asc then fallback = node end
		end
	end
	return fallback
end

function poetool.advice_context()
	local notables, keystones, taken = { }, { }, { }
	for id, node in pairs(build.spec.nodes) do
		local kind = node.type
		local own = not node.ascendancyName or node.ascendancyName == build.spec.curAscendClassName
		if (kind == "Notable" or kind == "Keystone") and own then
			if node.alloc then
				taken[#taken + 1] = { name = node.dn, kind = kind, stats = node.sd or { } }
			elseif node.path and #node.path > 0 and #node.path <= 10 then
				local list = kind == "Keystone" and keystones or notables
				list[#list + 1] = { id = id, name = node.dn, cost = #node.path, ascendancy = node.ascendancyName, stats = node.sd or { } }
			end
		end
	end
	local byCost = function(a, b) return a.cost == b.cost and a.name < b.name or a.cost < b.cost end
	sort(notables, byCost)
	sort(keystones, byCost)
	sort(taken, function(a, b) return a.name < b.name end)
	while #notables > 45 do table.remove(notables) end
	while #keystones > 8 do table.remove(keystones) end

	-- PoE 2 allows one copy of each support gem across all skills, so supports in use anywhere are left out.
	local supports, seen = { }, { }
	local group = mainSocketGroup()
	for _, g in ipairs(build.skillsTab.socketGroupList or { }) do
		for _, gem in ipairs(g.gemList or { }) do
			if gem.gemData and gem.gemData.name then seen[gem.gemData.name] = true end
		end
	end
	local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	if mainSkill and mainSkill.activeEffect then
		for _, gem in pairs(build.data.gems) do
			local effect = gem.grantedEffect
			if effect and effect.support and not effect.hidden and gem.name and not seen[gem.name] then
				local ok, fits = pcall(calcLib.canGrantedEffectSupportActiveSkill, effect, mainSkill)
				if ok and fits then
					seen[gem.name] = true
					supports[#supports + 1] = gem.name
				end
			end
		end
	end
	sort(supports)

	local used = build.spec:CountAllocNodes()
	return toJson({
		notables = notables,
		keystones = keystones,
		taken = taken,
		supports = supports,
		pointsUsed = used,
		mainSkill = group and activeGemName(group) or nil,
	})
end

local function calculate(override)
	local calcFunc = build.calcsTab:GetMiscCalculator()
	return headlineStats(calcFunc(override or { }, true))
end

local function whatifGem(change)
	local group = findGroup(change.skill)
	if not group then error("This build has no skill gems to change.") end
	local addId, addGem = nil, nil
	if trim(change.add) ~= "" then
		addId, addGem = findGem(change.add)
		if not addGem then error("Path of Building doesn't know a gem called \"" .. trim(change.add) .. "\".") end
		if not isSupport(addGem) then error(addGem.name .. " is a skill gem, not a support.") end
	end
	local removeIndex, removed
	if trim(change.remove) ~= "" then
		local want = trim(change.remove):lower():gsub("%s+support$", "")
		for i, gem in ipairs(group.gemList) do
			local n = gem.gemData and gem.gemData.name and gem.gemData.name:lower():gsub("%s+support$", "")
			if n == want then removeIndex = i break end
		end
		if not removeIndex then error(trim(change.remove) .. " isn't in that skill's supports.") end
	end
	if not addGem and not removeIndex then error("No gem to add or remove.") end
	if addGem and not removeIndex then
		local count = 0
		for _, gem in ipairs(group.gemList) do
			if isSupport(gem.gemData) then count = count + 1 end
		end
		if count >= 5 then error((activeGemName(group) or "That skill") .. " already has 5 supports, the most a skill can hold; one has to be replaced.") end
	end

	local before = calculate()
	if removeIndex then removed = table.remove(group.gemList, removeIndex) end
	local added
	if addGem then
		added = { nameSpec = "", level = 1, quality = 0, enabled = true, enableGlobal1 = true, enableGlobal2 = true,
			count = 1, new = true, corrupted = false, corruptLevel = 0, gemId = addId }
		group.gemList[#group.gemList + 1] = added
	end
	local ok, after = pcall(function()
		build.skillsTab:ProcessSocketGroup(group)
		if added then added.level = build.skillsTab:ProcessGemLevel(added.gemData) end
		return calculate()
	end)
	-- Put the group back exactly as it was, even if the calculation failed.
	if added then
		for i = #group.gemList, 1, -1 do
			if group.gemList[i] == added then table.remove(group.gemList, i) break end
		end
	end
	if removed then table.insert(group.gemList, removeIndex, removed) end
	build.skillsTab:ProcessSocketGroup(group)
	if not ok then error(after) end
	return { before = before, after = after, skill = activeGemName(group), added = addGem and addGem.name, removed = removed and removed.gemData and removed.gemData.name }
end

local function whatifPassive(change)
	local node = findNode(change.node)
	if not node then error("There's no passive called \"" .. trim(change.node) .. "\" on the tree.") end
	if node.alloc then error(node.dn .. " is already allocated.") end
	if not node.path or #node.path == 0 then error(node.dn .. " can't be reached from your allocated passives.") end
	local add, path = { }, { }
	for _, n in ipairs(node.path) do
		add[n] = true
		path[#path + 1] = n.id
	end
	return { before = calculate(), after = calculate({ addNodes = add }), node = node.id, name = node.dn, cost = #node.path, path = path }
end

local function whatifGear(change)
	local slotName = trim(change.slot)
	local slot = build.itemsTab.slots[slotName]
	if not slot then error("There's no gear slot called \"" .. slotName .. "\".") end
	local current = slot.selItemId and slot.selItemId ~= 0 and build.itemsTab.items[slot.selItemId] or nil
	local base = trim(change.base)
	if base == "" or not build.data.itemBases[base] then base = current and current.baseName or "" end
	if base == "" then error("Name a base type for the empty " .. slotName .. " slot.") end

	local implicits = { }
	if current and current.baseName == base then
		for _, modLine in ipairs(current.implicitModLines or { }) do implicits[#implicits + 1] = modLine.line end
	end
	local lines = { "Rarity: RARE", "Suggested item", base, "Implicits: " .. #implicits }
	for _, l in ipairs(implicits) do lines[#lines + 1] = l end
	local mods = { }
	for _, m in ipairs(change.mods or { }) do
		m = trim(m)
		if m ~= "" then
			mods[#mods + 1] = m
			lines[#lines + 1] = m
		end
	end
	if #mods == 0 then error("No mods to try on the item.") end

	local item = new("Item", concat(lines, "\n"))
	if not item.base then error("Path of Building couldn't read an item with base \"" .. base .. "\".") end
	local unknown = { }
	for _, modLine in ipairs(item.explicitModLines or { }) do
		if modLine.extra or not modLine.modList or #modLine.modList == 0 then unknown[#unknown + 1] = modLine.line end
	end
	return {
		before = calculate(),
		after = calculate({ repSlotName = slotName, repItem = item }),
		slot = slotName,
		base = base,
		replaces = current and (current.title or current.name) or nil,
		unknown = unknown,
	}
end

-- One change, measured: { kind = "gem" | "passive" | "gear", ... } as JSON.
function poetool.whatif(json)
	local change = dkjson.decode(json)
	if type(change) ~= "table" then error("whatif expects a JSON object") end
	local result
	if change.kind == "gem" then result = whatifGem(change)
	elseif change.kind == "passive" then result = whatifPassive(change)
	elseif change.kind == "gear" then result = whatifGear(change)
	else error("Unknown change kind: " .. tostring(change.kind)) end
	return toJson(result)
end

-- Hover details -----------------------------------------------------------------------------
-- PoB's own tooltip for a passive, an equipped item or a skill gem: the lines desktop PoB shows
-- on hover, built by the same functions, stat differences included (PoB measures those on a
-- copy, so the build is unchanged). Lines keep PoB's colour codes (^7, ^xRRGGBB). Desktop-only
-- hints ("Tip: Press Ctrl+D…", "Hold Shift…") are left out.

local gemTooltip = LoadModule("Classes/GemTooltip")

local function blank(text)
	return StripEscapes(text):match("^%s*$") ~= nil
end

local function tooltipLines(tooltip)
	local lines = { }
	for _, line in ipairs(tooltip.lines) do
		local last = lines[#lines]
		if line.text then
			local isTip = StripEscapes(line.text):match("^%s*Tip:") or (blank(line.text) and line.text:find(colorCodes.TIP, 1, true))
			if not isTip and not (blank(line.text) and (not last or last.separator)) then
				lines[#lines + 1] = { size = line.size, text = line.text, italic = line.font and line.font:find("ITALIC") and true or nil }
			end
		elseif last and not last.separator then
			lines[#lines + 1] = { separator = true }
		end
	end
	while lines[#lines] and (lines[#lines].separator or blank(lines[#lines].text)) do
		lines[#lines] = nil
	end
	return lines
end

local function nodeTooltip(id)
	local node = build.spec.nodes[tonumber(id)]
	if not node then error("No passive with id " .. tostring(id)) end
	-- The tree view works this out each frame before drawing tooltips.
	local incSmallPassiveSkillEffect = 0
	for _, allocated in pairs(build.spec.allocNodes) do
		incSmallPassiveSkillEffect = incSmallPassiveSkillEffect + allocated.modList:Sum("INC", nil, "SmallPassiveSkillEffect")
	end
	local viewer = build.treeTab.viewer
	viewer.skillTooltip:Clear()
	local tooltip = new("Tooltip")
	viewer:AddNodeTooltip(tooltip, node, build, incSmallPassiveSkillEffect)
	local result = { lines = tooltipLines(tooltip) }
	if viewer.skillTooltip.lines[1] then result.skill = tooltipLines(viewer.skillTooltip) end
	return result
end

local function itemTooltip(slotName)
	local itemsTab = build.itemsTab
	local slot = itemsTab.slots[slotName]
	local item = slot and slot.selItemId and slot.selItemId ~= 0 and itemsTab.items[slot.selItemId]
	if not item then error("Nothing is equipped in " .. tostring(slotName)) end
	local tooltip = new("Tooltip")
	-- Compare against this slot only, as PoB does by default ("Show tooltips only for affected slots").
	local slotOnly = main.slotOnlyTooltips
	main.slotOnlyTooltips = true
	local ok, err = pcall(itemsTab.AddItemTooltip, itemsTab, tooltip, item, slot)
	main.slotOnlyTooltips = slotOnly
	if not ok then error(err, 0) end
	return { lines = tooltipLines(tooltip), header = tooltip.tooltipHeader or nil }
end

local function gemTooltipFor(groupIndex, name)
	local group = build.skillsTab.socketGroupList[tonumber(groupIndex)]
	for _, gem in ipairs(group and group.gemList or { }) do
		if gem.gemData and gem.gemData.name == name then
			local tooltip = new("Tooltip")
			tooltip.maxWidth = 600
			gemTooltip.AddGemTooltip(tooltip, build, gem)
			return { lines = tooltipLines(tooltip), header = "GEM" }
		end
	end
	error("No gem called " .. tostring(name) .. " in that skill")
end

-- { kind = "node", id } | { kind = "item", slot } | { kind = "gem", group, name } as JSON.
function poetool.tooltip(json)
	local request = dkjson.decode(json)
	if type(request) ~= "table" then error("tooltip expects a JSON object") end
	local result
	if request.kind == "node" then result = nodeTooltip(request.id)
	elseif request.kind == "item" then result = itemTooltip(request.slot)
	elseif request.kind == "gem" then result = gemTooltipFor(request.group, request.name)
	else error("Unknown tooltip kind: " .. tostring(request.kind)) end
	return toJson(result)
end

-- Content newer than this PoB version ----------------------------------------------------------
-- PoB leaves out what it doesn't know without a word: an item whose base it doesn't know is
-- dropped and its slot emptied, a gem keeps its name but has no data, an unknown passive is
-- skipped. The build still opens, so the numbers silently leave them out. missing() compares the
-- loaded XML with what PoB kept and lists what counts toward the numbers: equipped items in the
-- active item set (weapon swap excepted) and jewels on the active tree, gems, and passives.

local function xmlChildren(node, elem)
	local list = { }
	for _, child in ipairs(node or { }) do
		if type(child) == "table" and child.elem == elem then list[#list + 1] = child end
	end
	return list
end

-- The name a player knows an item by, from PoB's item text: a unique's name, a rare's base
-- (its name is random), otherwise the first line.
local function itemLabel(text)
	local lines = { }
	for line in tostring(text or ""):gmatch("[^\r\n]+") do
		line = trim(line)
		if line ~= "" then lines[#lines + 1] = line end
	end
	local i, rarity = 1, nil
	while lines[i] and (lines[i]:match("^Item Class:") or lines[i]:match("^Rarity:")) do
		rarity = lines[i]:match("^Rarity:%s*(%a+)") or rarity
		i = i + 1
	end
	rarity = rarity and rarity:upper()
	if rarity == "RARE" then return lines[i + 1] or lines[i] or "?" end
	return lines[i] or "?"
end

function poetool.missing()
	local result = { items = { }, gems = { }, passives = 0 }
	local document = loadedXml and common.xml.ParseXML(loadedXml)
	local root = document and document[1]
	if type(root) ~= "table" then return toJson(result) end
	local items = build.itemsTab.items

	local itemText = { }
	local itemsNode = xmlChildren(root, "Items")[1]
	for _, node in ipairs(xmlChildren(itemsNode, "Item")) do
		for _, child in ipairs(node) do
			if type(child) == "string" then itemText[tonumber(node.attrib.id)] = child break end
		end
	end
	local function check(slotName, itemId)
		itemId = tonumber(itemId)
		-- An id with no item text is a broken reference, not newer content.
		if itemId and itemId ~= 0 and itemText[itemId] and not items[itemId] and not slotName:find("Swap") then
			result.items[#result.items + 1] = { slot = slotName, name = itemLabel(itemText[itemId]) }
		end
	end
	if itemsNode then
		local active = itemsNode.attrib.activeItemSet
		local sets = xmlChildren(itemsNode, "ItemSet")
		for _, set in ipairs(sets) do
			if set.attrib.id == active or (not active and set == sets[1]) then
				for _, slot in ipairs(xmlChildren(set, "Slot")) do check(slot.attrib.name or "", slot.attrib.itemId) end
			end
		end
		-- Builds saved before item sets list their slots directly.
		if #sets == 0 then
			for _, slot in ipairs(xmlChildren(itemsNode, "Slot")) do check(slot.attrib.name or "", slot.attrib.itemId) end
		end
	end

	local treeNode = xmlChildren(root, "Tree")[1]
	local specs = xmlChildren(treeNode, "Spec")
	local spec = treeNode and specs[tonumber(treeNode.attrib.activeSpec) or 1] or specs[1]
	if spec then
		for id in tostring(spec.attrib.nodes or ""):gmatch("%d+") do
			if not build.spec.nodes[tonumber(id)] then result.passives = result.passives + 1 end
		end
		for _, sockets in ipairs(xmlChildren(spec, "Sockets")) do
			for _, socket in ipairs(xmlChildren(sockets, "Socket")) do check("Jewel socket", socket.attrib.itemId) end
		end
	end

	-- Only gems PoB doesn't recognise. An ambiguous name (in hand-written builds without gem ids)
	-- isn't newer content, so it's not listed.
	local seen = { }
	for index, group in ipairs(build.skillsTab.socketGroupList or { }) do
		-- Keep PoB's main-skill exception even if the socket group is turned off.
		if not group.source and (index == build.mainSocketGroup or (group.enabled and group.slotEnabled)) then
			for _, gem in ipairs(group.gemList or { }) do
				local name = trim(gem.nameSpec)
				local unknown = not gem.gemData and tostring(gem.errMsg or ""):find("^Unrecognised")
				if gem.enabled and unknown and name ~= "" and not seen[name] then
					seen[name] = true
					result.gems[#result.gems + 1] = name
				end
			end
		end
	end
	return toJson(result)
end

function poetool.allocated_nodes()
	local ids = { }
	for id in pairs(build.spec.allocNodes) do ids[#ids + 1] = id end
	table.sort(ids)
	return "[" .. table.concat(ids, ",") .. "]"
end

-- Runs a full garbage collection and returns the live Lua heap in KB.
function poetool.gc()
	collectgarbage("collect")
	return tostring(math.floor(collectgarbage("count")))
end

-- Development only: run a Lua snippet inside the engine and return its result.
function poetool.eval(code)
	local fn = assert((loadstring or load)(code, "=eval"))
	return tostring(fn())
end

function poetool_call(name, payload)
	local fn = poetool[name]
	if not fn then error("unknown poetool call: " .. tostring(name)) end
	return fn(payload)
end

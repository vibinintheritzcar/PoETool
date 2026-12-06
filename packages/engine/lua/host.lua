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
	if #code > 1024 * 1024 then error("POETOOL_BUILD_TOO_LARGE") end
	code = code:gsub("%s", "")
	local xml = Inflate(common.base64.decode(code:gsub("-", "+"):gsub("_", "/")), 8 * 1024 * 1024)
	if xml and #xml > 8 * 1024 * 1024 then error("POETOOL_BUILD_TOO_LARGE") end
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
	-- A minion skill's damage is the minion's: PoB keeps it in its own output table.
	local minion = type(out.Minion) == "table" and out.Minion or nil
	if minion then stats.MinionDPS = minion.CombinedDPS or minion.TotalDPS end
	return stats
end

-- Headline numbers and identity of the loaded build.
function poetool.summary()
	local out = build.calcsTab.mainOutput
	local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	local skillName = mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.grantedEffect.name or nil
	local config = build.configTab
	local selected = config.configSets[config.activeConfigSetId]
	local input = selected and selected.input or { }
	local boss = config.varControls.enemyIsBoss
	local preset = input.enemyIsBoss or (boss and boss.list[boss.selIndex] and boss.list[boss.selIndex].val)
	local overrides = { }
	for key, value in pairs(input) do
		if key ~= "enemyIsBoss" and (key:find("^enemy") or key:find("^condition") or key:find("^use")) then
			overrides[key] = value
		end
	end
	return encode({
		className = build.spec.curClassName,
		ascendancy = build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = skillName,
		treeVersion = build.spec.treeVersion,
		context = { preset = preset, config = selected and selected.title or "Default", passiveTree = build.spec.title or "Default", overrides = overrides },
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
				-- PoB's own text for the item, so another build's ranking can try this exact item.
				raw = item:BuildRaw(),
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

-- Support gems that work with the main skill, by name, with their gem ids. PoE 2 allows one copy of
-- each support gem across all skills, so supports in use anywhere are left out.
local function compatibleSupports()
	local list, seen = { }, { }
	for _, g in ipairs(build.skillsTab.socketGroupList or { }) do
		for _, gem in ipairs(g.gemList or { }) do
			if gem.gemData and gem.gemData.name then seen[gem.gemData.name] = true end
		end
	end
	local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	if mainSkill and mainSkill.activeEffect then
		for gemId, gem in pairs(build.data.gems) do
			local effect = gem.grantedEffect
			if effect and effect.support and not effect.hidden and gem.name and not seen[gem.name] then
				local ok, fits = pcall(calcLib.canGrantedEffectSupportActiveSkill, effect, mainSkill)
				if ok and fits then
					seen[gem.name] = true
					list[#list + 1] = { id = gemId, name = gem.name }
				end
			end
		end
	end
	sort(list, function(a, b) return a.name < b.name end)
	return list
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

	local supports = { }
	for _, s in ipairs(compatibleSupports()) do supports[#supports + 1] = s.name end
	local group = mainSocketGroup()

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

-- Calculates the build with one support added to a skill's group and/or one gem taken out, then
-- puts the group back exactly as it was, even if the calculation failed. Returns the numbers, or
-- nil and the error.
local function withGems(group, addId, removeIndex)
	local removed = removeIndex and table.remove(group.gemList, removeIndex)
	local added
	if addId then
		added = { nameSpec = "", level = 1, quality = 0, enabled = true, enableGlobal1 = true, enableGlobal2 = true,
			count = 1, new = true, corrupted = false, corruptLevel = 0, gemId = addId }
		group.gemList[#group.gemList + 1] = added
	end
	local ok, after = pcall(function()
		build.skillsTab:ProcessSocketGroup(group)
		if added then added.level = build.skillsTab:ProcessGemLevel(added.gemData) end
		return calculate()
	end)
	if added then
		for i = #group.gemList, 1, -1 do
			if group.gemList[i] == added then table.remove(group.gemList, i) break end
		end
	end
	if removed then table.insert(group.gemList, removeIndex, removed) end
	build.skillsTab:ProcessSocketGroup(group)
	if not ok then return nil, after end
	return after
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
	removed = removeIndex and group.gemList[removeIndex]
	local after, err = withGems(group, addGem and addId, removeIndex)
	if not after then error(err) end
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

-- The item checker (D44): an item as the game copies it (Ctrl+C on an item), measured in place of
-- each piece it could replace. PoB reads the game's text itself, "Item Class:" line included.
local CHECK_SLOTS = { "Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt" }

local function whatifItem(change)
	local raw = tostring(change.raw or ""):gsub("\r\n?", "\n")
	if trim(raw) == "" then error("Paste an item first.") end
	local ok, item = pcall(new, "Item", raw)
	if not ok or not item or not item.base then
		error("Path of Building couldn't read that as an item. In the game, hover the item and press Ctrl+C, then paste here.")
	end
	local unknown = { }
	for _, list in ipairs({ item.implicitModLines or { }, item.explicitModLines or { } }) do
		for _, modLine in ipairs(list) do
			if modLine.extra or not modLine.modList or #modLine.modList == 0 then unknown[#unknown + 1] = modLine.line end
		end
	end
	local before = calculate()
	local slots = { }
	for _, slotName in ipairs(CHECK_SLOTS) do
		if build.itemsTab.slots[slotName] and build.itemsTab:IsItemValidForSlot(item, slotName) then
			-- (equipped() is defined further down, after this function.)
			local slot = build.itemsTab.slots[slotName]
			local current = slot.selItemId and slot.selItemId ~= 0 and build.itemsTab.items[slot.selItemId] or nil
			slots[#slots + 1] = {
				slot = slotName,
				after = calculate({ repSlotName = slotName, repItem = item }),
				replaces = current and (current.title or current.name) or nil,
			}
		end
	end
	if #slots == 0 then
		error((item.title or item.name or "That item") .. " doesn't go in a gear slot the checker measures (weapons, armour, jewellery and belts).")
	end
	return {
		before = before,
		slots = slots,
		item = {
			name = item.title or item.name,
			base = item.baseName,
			rarity = item.rarity,
			type = item.type,
			corrupted = item.corrupted or nil,
			unidentified = (raw:find("\nUnidentified") ~= nil) or nil,
		},
		unknown = unknown,
	}
end

-- The map mod check (D44): a waystone as the game copies it, each mod measured where PoB can.
-- PoB2 has no map-mod options of its own, so a mod goes in the way a player would set it up by
-- hand: player mods as Configuration "custom modifiers" (PoB's own parser reads them), monster
-- damage, crit, speed and resistances as mods on the enemy, penetration as the enemy settings.
-- Wordings are the game's, as PoB's trade data lists them. A mod PoB can't model is reported
-- as such, never guessed.

local MAP_HIT_KEYS = { "LifeRegenRecovery", "PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken", "ChaosMaximumHitTaken" }

local function mapStats(out)
	local stats = headlineStats(out)
	for _, key in ipairs(MAP_HIT_KEYS) do stats[key] = out[key] end
	return stats
end

-- Calculates the build with some map mods in effect, then puts the configuration back exactly
-- as it was, even if the calculation failed.
local function withMapMods(effect)
	local config = build.configTab
	local input = config.input
	-- Keys and values apart: a setting that was empty (nil) has to be emptied again.
	local keys, saved = { "customMods" }, { customMods = input.customMods }
	for key in pairs(effect.inputs or { }) do
		keys[#keys + 1] = key
		saved[key] = input[key]
	end
	local ok, result = pcall(function()
		for key, value in pairs(effect.inputs or { }) do input[key] = value end
		if effect.player and #effect.player > 0 then
			local own = input.customMods and input.customMods ~= "" and (input.customMods .. "\n") or ""
			input.customMods = own .. concat(effect.player, "\n")
		end
		config:BuildModList()
		for _, m in ipairs(effect.enemy or { }) do config.enemyModList:NewMod(m[1], m[2], m[3], "Waystone") end
		local calcFunc = build.calcsTab.calcs.getMiscCalculator(build)
		return mapStats(calcFunc({ }, true))
	end)
	for _, key in ipairs(keys) do input[key] = saved[key] end
	config:BuildModList()
	if not ok then error(result) end
	return result
end

local ELEMENTS = { fire = "Fire", cold = "Cold", lightning = "Lightning", chaos = "Chaos" }

-- The enemy's penetration of one resistance, raised by n (the settings hold a number or nothing).
local function penInput(inputs, element, n)
	local key = "enemy" .. element .. "Pen"
	local input, placeholder = build.configTab.input, build.configTab.placeholder or { }
	inputs[key] = (inputs[key] or tonumber(input[key]) or tonumber(placeholder[key]) or 0) + n
end

-- Each rule reads one line and returns how to measure it ({ player, enemy, inputs }) or a note.
-- kind: "measured", "slower" (monsters take longer to kill), "note" (PoB can't model it),
-- "reward" (more loot, no danger). Numbers come from the line.
local MAP_RULES = {
	{ "^([%+%-]?%d+)%% maximum Player Resistances$", function(n) return { player = { n .. "% to all maximum Resistances" } } end },
	{ "^Monsters deal (%d+)%% increased Damage$", function(n) return { enemy = { { "Damage", "INC", tonumber(n) } } } end },
	{ "^(%d+)%% increased Monster Damage$", function(n) return { enemy = { { "Damage", "INC", tonumber(n) } } } end },
	{ "^Monsters deal (%d+)%% of Damage as Extra (%a+)$", function(n, t)
		local element = ELEMENTS[t:lower()]
		if not element then return nil end
		return { enemy = { { "DamageGainAs" .. element, "BASE", tonumber(n) } }, element = element }
	end },
	{ "^Monster Damage Penetrates (%d+)%% Elemental Resistances$", function(n)
		local inputs = { }
		for _, e in ipairs({ "Fire", "Cold", "Lightning" }) do penInput(inputs, e, tonumber(n)) end
		return { inputs = inputs }
	end },
	{ "^Monster Damage penetrates (%d+)%% of (%a+) Resistance$", function(n, t)
		local element = ELEMENTS[t:lower()]
		if not element then return nil end
		local inputs = { }
		penInput(inputs, element, tonumber(n))
		return { inputs = inputs, element = element }
	end },
	{ "^Monsters have (%d+)%% increased Critical Hit Chance$", function(n) return { enemy = { { "CritChance", "INC", tonumber(n) } } } end },
	{ "^Monsters have %+?(%d+)%% Critical Damage Bonus$", function(n) return { enemy = { { "CritMultiplier", "BASE", tonumber(n) } } } end },
	{ "^%+(%d+)%% Monster Elemental Resistances$", function(n) return { enemy = { { "ElementalResist", "BASE", tonumber(n) } } } end },
	{ "^Monsters take (%d+)%% increased Damage$", function(n) return { enemy = { { "DamageTaken", "INC", tonumber(n) } } } end },
	{ "^(%d+)%% more Monster Life$", function(n) return { kind = "slower", amount = tonumber(n) } end },
	{ "^Monsters gain (%d+)%% of maximum Life as Extra maximum Energy Shield$", function(n) return { kind = "slower", amount = tonumber(n) } end },
	{ "^Players are periodically Cursed with (.+)$", function(name) return { player = { "You are Cursed with " .. name }, curse = name, periodic = true } end },
	{ "^Players are Cursed with (.+)$", function(name) return { player = { "You are Cursed with " .. name }, curse = name } end },
}

-- Lines that only add loot or monsters to kill.
local REWARD_PATTERNS = { "increased Quantity of", "increased Rarity of", "Pack Size", "Experience", "Waystones?", "increased number of",
	"increased Magic Monsters", "increased number of Rare Monsters", "Monster Rarity", "chance to contain", "additional packs of" }

local MAP_NOTES = {
	{ "chance to Poison", "Monsters can poison you. Poison is chaos damage over time, so chaos resistance and life recovery matter." },
	{ "chance to inflict Bleeding", "Monsters can make you bleed. Bleeding is physical damage over time, worse while you move." },
	{ "patches of Ignited Ground", "Burning ground deals fire damage over time while you stand in it." },
	{ "patches of Chilled Ground", "Chilled ground slows you while you stand in it." },
	{ "patches of Shocked Ground", "Shocked ground makes you take more damage while you stand in it." },
	{ "Mana Siphoning Ground", "Some ground drains your mana while you stand in it." },
	{ "deal no damage for 3 out of every 10 seconds", "You and your minions deal no damage 30% of the time, so fights take longer." },
	{ "additional Projectiles", "Monsters fire more projectiles, so ranged packs hit harder at close range." },
	{ "increased Area of Effect", "Monster area attacks are bigger and harder to dodge." },
	{ "increased Accuracy Rating", "Monsters hit you more often, so evasion helps less." },
	{ "steal Power, Frenzy and Endurance charges", "Monsters can steal your charges." },
	{ "Freeze Buildup", "Monsters freeze you faster." },
	{ "Shock Chance", "Monsters shock you more often." },
	{ "Stun Buildup", "Monsters stun you faster." },
	{ "Flammability Magnitude", "Monsters ignite you more easily." },
	{ "Elemental Ailment Application", "Monsters apply elemental ailments more easily." },
	{ "Break Armour", "Monsters break your armour as they hit you." },
	{ "Grasping Vine", "Monster hits slow you with vines." },
	{ "Marked for Death", "You take more damage for a while after killing a rare or unique monster." },
	{ "reduced Flask Charges", "Your flasks refill more slowly." },
	{ "Ailment Threshold", "Your ailments build up more slowly on monsters." },
	{ "Stun Threshold", "Monsters are harder to stun." },
	{ "less effect of Curses on Monsters", "Your curses are weaker against monsters." },
	{ "increased Attack, Cast and Movement Speed", "Monsters attack, cast and move faster, so you're hit more often." },
	{ "increased Monster Attack Speed", "Monsters attack faster, so you're hit more often." },
	{ "increased Monster Cast Speed", "Monsters cast faster, so you're hit more often." },
	{ "increased Monster Movement Speed", "Monsters reach you sooner." },
	{ "Monsters are Armoured", "Monsters take less physical damage." },
	{ "Monsters are Evasive", "Monsters dodge more of your attacks." },
	{ "increased Armour, Evasion and Energy Shield", "Monsters have tougher defences." },
}

local function mapLine(line)
	for _, rule in ipairs(MAP_RULES) do
		local caps = { line:match(rule[1]) }
		if #caps > 0 then
			local effect = rule[2]((table.unpack or unpack)(caps))
			if effect then
				effect.kind = effect.kind or "measured"
				return effect
			end
		end
	end
	-- Other player mods: PoB reads them as a custom modifier when it can (e.g. "40% less ...").
	local rest = line:match("^Players have (.+)$") or line:match("^Players (.+)$")
	if rest then
		local mods, extra = modLib.parseMod(rest)
		if mods and #mods > 0 and not extra then return { kind = "measured", player = { rest } } end
	end
	for _, pattern in ipairs(REWARD_PATTERNS) do
		if line:find(pattern) and not line:find("^Monsters") and not line:find("^Players") then return { kind = "reward" } end
	end
	for _, n in ipairs(MAP_NOTES) do
		if line:find(n[1], 1, true) then return { kind = "note", note = n[2] } end
	end
	return { kind = "unknown" }
end

local function whatifMap(change)
	local raw = tostring(change.raw or ""):gsub("\r\n?", "\n")
	if trim(raw) == "" then error("Paste a waystone first.") end
	local itemClass = raw:match("Item Class: ([^\n]+)")
	if itemClass and not itemClass:find("Waystone") and not itemClass:find("Map") then
		error("That's " .. trim(itemClass):lower() .. ", not a waystone. Copy a waystone in the game with Ctrl+C and paste it here.")
	end
	local tier = tonumber(raw:match("Waystone Tier: (%d+)") or raw:match("Map Tier: (%d+)") or "")
	-- The game's text: blocks between "--------" lines. The first names the item; blocks of
	-- "Name: value" lines are properties; the rest are mods.
	local blocks, current = { }, { }
	for line in (raw .. "\n"):gmatch("([^\n]*)\n") do
		line = trim(line)
		if line:find("^%-%-%-%-") then
			if #current > 0 then blocks[#blocks + 1] = current end
			current = { }
		elseif line ~= "" then
			current[#current + 1] = line
		end
	end
	if #current > 0 then blocks[#blocks + 1] = current end
	if #blocks == 0 then error("Paste a waystone first.") end
	local name
	for _, line in ipairs(blocks[1]) do
		if not line:find("^Item Class:") and not line:find("^Rarity:") then name = line break end
	end
	local mods, unidentified, corrupted = { }, false, false
	for i = 2, #blocks do
		for _, line in ipairs(blocks[i]) do
			if line == "Unidentified" then unidentified = true
			elseif line == "Corrupted" then corrupted = true
			elseif line:find("^[%a' ]+: ") or line:find("^Requires") or line:find("^Note:") then
				-- a property ("Waystone Tier: 15"), requirement or note
			else
				mods[#mods + 1] = (line:gsub("%s*%((%a+)%)$", ""))
			end
		end
	end
	if not itemClass and not tier and #mods == 0 then
		error("That doesn't look like a waystone. In the game, hover the waystone and press Ctrl+C, then paste here.")
	end

	-- The base comes from a fresh calculator too, so both sides are worked out the same way.
	local before = withMapMods({ })
	local results, all = { }, { player = { }, enemy = { }, inputs = { } }
	for _, line in ipairs(mods) do
		local effect = mapLine(line)
		local entry = { line = line, kind = effect.kind, note = effect.note, amount = effect.amount, element = effect.element, curse = effect.curse }
		if effect.kind == "measured" then
			local ok, after = pcall(withMapMods, effect)
			if ok then
				entry.after = after
				for _, l in ipairs(effect.player or { }) do all.player[#all.player + 1] = l end
				for _, m in ipairs(effect.enemy or { }) do all.enemy[#all.enemy + 1] = m end
				for key, value in pairs(effect.inputs or { }) do
					-- Two penetration lines add up.
					local start = tonumber(build.configTab.input[key]) or tonumber((build.configTab.placeholder or { })[key]) or 0
					all.inputs[key] = (all.inputs[key] or start) + (value - start)
				end
			else
				entry.kind = "note"
				entry.note = "Path of Building couldn't measure this one."
			end
		end
		results[#results + 1] = entry
	end
	local together = (#all.player > 0 or #all.enemy > 0 or next(all.inputs)) and withMapMods(all) or nil
	return { before = before, mods = results, together = together, map = { name = name, tier = tier, unidentified = unidentified or nil, corrupted = corrupted or nil } }
end

-- The crafting helper (D44): the mods an item can still gain, each measured on the character.
-- Eligibility follows PoB's own crafting screen (ItemsTab:UpdateAffixControl): the mod's type,
-- its group not already on the item, a spawn weight above 0 for the base, and its level within
-- the item level. PoB's mod data has no real spawn weights (all 1 or 0), so no odds are given.
-- Each group offers its best tier at the item's level, measured at a middle roll.

-- "+(5-8) to Strength" -> a pattern that matches "+7 to Strength" as the game prints it.
local affixPatterns = { }
local function affixPattern(text)
	local cached = affixPatterns[text]
	if cached then return cached end
	local p = text:gsub("%((%-?[%d%.]+)%-(%-?[%d%.]+)%)", "\1"):gsub("%d+%.?%d*", "\1")
	p = p:gsub("([%^%$%(%)%%%.%[%]%*%+%-%?])", "%%%1"):gsub("\1", "[%%d%%.]+")
	affixPatterns[text] = "^" .. p .. "$"
	return affixPatterns[text]
end

-- The affix (prefix or suffix) an explicit line most likely is, among those the base can roll.
local function affixFor(item, line)
	for modId, mod in pairs(item.affixes or { }) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and item:GetModSpawnWeight(mod) > 0 then
			for _, text in ipairs(mod) do
				if line:match(affixPattern(text)) then return modId, mod end
			end
		end
	end
	return nil
end

local function equippedName(slotName)
	local slot = build.itemsTab.slots[slotName]
	local item = slot and slot.selItemId and slot.selItemId ~= 0 and build.itemsTab.items[slot.selItemId] or nil
	return item and (item.title or item.name) or nil
end

local function craftItem(change)
	local item, slotName, current
	local raw = tostring(change.raw or ""):gsub("\r\n?", "\n")
	if trim(raw) ~= "" then
		local ok, parsed = pcall(new, "Item", raw)
		if not ok or not parsed or not parsed.base then
			error("Path of Building couldn't read that as an item. In the game, hover the item and press Ctrl+C, then paste here.")
		end
		item = parsed
	else
		slotName = trim(change.slot)
		local slot = build.itemsTab.slots[slotName]
		current = slot and slot.selItemId and slot.selItemId ~= 0 and build.itemsTab.items[slot.selItemId] or nil
		if not current then error("There's no item in your " .. slotName .. ".") end
		item = new("Item", current:BuildRaw())
	end

	local name = item.title or item.name or item.baseName
	if item.rarity == "UNIQUE" or item.rarity == "RELIC" then error(name .. " is unique, so it can't gain new modifiers.") end
	if item.corrupted then error(name .. " is corrupted, so it can't be changed.") end
	if item.mirrored then error(name .. " is mirrored, so it can't be changed.") end

	-- Where it's measured: the slot asked for, else the first one it fits.
	local slots = { }
	for _, s in ipairs(CHECK_SLOTS) do
		if build.itemsTab.slots[s] and build.itemsTab:IsItemValidForSlot(item, s) then slots[#slots + 1] = s end
	end
	if #slots == 0 then error(name .. " doesn't go in a gear slot the helper measures (weapons, armour, jewellery and belts).") end
	if not slotName or not build.itemsTab.slots[slotName] then
		slotName = slots[1]
		for _, s in ipairs(slots) do
			if trim(change.slot) == s then slotName = s end
		end
	end

	-- What's on it now.
	local used, groups, unknown = { Prefix = 0, Suffix = 0 }, { }, { }
	for _, modLine in ipairs(item.explicitModLines or { }) do
		local _, mod = affixFor(item, modLine.line)
		if mod then
			if not groups[mod.group] then used[mod.type] = used[mod.type] + 1 end
			groups[mod.group] = true
		else
			unknown[#unknown + 1] = modLine.line
		end
	end
	local perSide = item.rarity == "MAGIC" and 1 or 3
	local limit = { Prefix = perSide, Suffix = perSide }

	-- Each group the item can still gain: its best tier within the item level, and how many tiers
	-- the group has above the item level.
	local level = item.itemLevel or 1
	local best, higher = { }, { }
	for modId, mod in pairs(item.affixes or { }) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and not groups[mod.group] and item:GetModSpawnWeight(mod) > 0 then
			if (mod.level or 0) <= level then
				local b = best[mod.group]
				if not b or (mod.level or 0) > (b.mod.level or 0) then best[mod.group] = { id = modId, mod = mod } end
			else
				higher[mod.group] = (higher[mod.group] or 0) + 1
			end
		end
	end

	local baseRaw = item:BuildRaw()
	local before = calculate()
	local asIs = calculate({ repSlotName = slotName, repItem = new("Item", baseRaw) })
	local options = { Prefix = { }, Suffix = { } }
	for group, b in pairs(best) do
		local side = b.mod.type
		if used[side] < limit[side] then
			local lines, ranges = { }, { }
			for _, text in ipairs(b.mod) do
				lines[#lines + 1] = itemLib.applyRange(text, 0.5)
				ranges[#ranges + 1] = text
			end
			local ok, after = pcall(function()
				return calculate({ repSlotName = slotName, repItem = new("Item", baseRaw .. "\n" .. concat(lines, "\n")) })
			end)
			if ok then
				local list = options[side]
				list[#list + 1] = { group = group, lines = lines, ranges = ranges, level = b.mod.level, affix = b.mod.affix, higher = higher[group], after = after }
			end
		end
	end

	return {
		before = before,
		after = asIs,
		slot = slotName,
		fits = slots,
		-- A pasted item is measured in place of what's in the slot now.
		replaces = not current and equippedName(slotName) or nil,
		item = { name = name, base = item.baseName, rarity = item.rarity, itemLevel = level, fromSlot = current and slotName or nil },
		craft = {
			prefixes = { used = used.Prefix, limit = limit.Prefix, options = options.Prefix },
			suffixes = { used = used.Suffix, limit = limit.Suffix, options = options.Suffix },
		},
		unknown = unknown,
	}
end

-- One change, measured: { kind = "gem" | "passive" | "gear" | "item" | "map" | "craft", ... } as JSON.
function poetool.whatif(json)
	local change = dkjson.decode(json)
	if type(change) ~= "table" then error("whatif expects a JSON object") end
	local result
	if change.kind == "gem" then result = whatifGem(change)
	elseif change.kind == "passive" then result = whatifPassive(change)
	elseif change.kind == "gear" then result = whatifGear(change)
	elseif change.kind == "item" then result = whatifItem(change)
	elseif change.kind == "map" then result = whatifMap(change)
	elseif change.kind == "craft" then result = craftItem(change)
	else error("Unknown change kind: " .. tostring(change.kind)) end
	return toJson(result)
end

-- Upgrade engine (D2, D13) ---------------------------------------------------------------------
-- rank measures every candidate change of one kind, each alone on a copy of the calculation as
-- whatif does, and returns PoB's numbers before and after each; the app ranks them for the
-- player's goal. Nothing changes the build.
--   gems:     supports that work with the main skill and aren't used anywhere, added to a free
--             socket, or in place of the support whose loss costs least damage when all 5 are used;
--   passives: notables and keystones within maxCost points, plus the target's (target ids), each
--             with its whole path;
--   gear:     the target's items ({ slot, raw }), each in place of yours;
--   fixes:    a resistance roll ({ element, amount }) added to the equipped non-unique piece with
--             the fewest mods that doesn't have that resistance yet.

local FIX_SLOTS = { "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt" }

local function equipped(slotName)
	local slot = build.itemsTab.slots[slotName]
	return slot and slot.selItemId and slot.selItemId ~= 0 and build.itemsTab.items[slot.selItemId] or nil
end

local function rankGems(request)
	-- Measured in chunks (from, count over the candidate list) so other calls, such as hover
	-- tooltips, get a turn between them; `total` says how many candidates there are.
	local from = math.max(1, math.floor(tonumber(request.from) or 1))
	local last = request.count and from + math.floor(tonumber(request.count) or 0) - 1 or math.huge
	local group = mainSocketGroup()
	if not group then return { options = { } } end
	local supports = { }
	for i, gem in ipairs(group.gemList or { }) do
		if isSupport(gem.gemData) then supports[#supports + 1] = i end
	end
	local replace, replaceName
	if #supports >= 5 then
		local base = calculate().CombinedDPS or 0
		local least
		for _, i in ipairs(supports) do
			local after = withGems(group, nil, i)
			local loss = after and base - (after.CombinedDPS or 0)
			if loss and (not least or loss < least) then least, replace = loss, i end
		end
		replaceName = replace and group.gemList[replace].gemData.name
		if not replace then return { options = { } } end
	end
	-- A skill takes one support of each family (Fire Penetration I or II), so families already in
	-- the group are left out. Lineage supports are rare boss drops, not a next step.
	local families = { }
	for i, gem in ipairs(group.gemList or { }) do
		if i ~= replace and gem.gemData then families[gem.gemData.gemFamily or gem.gemData.name] = true end
	end
	local options, total = { }, 0
	for _, s in ipairs(compatibleSupports()) do
		local gem = build.data.gems[s.id]
		local family = gem.gemFamily or gem.name
		if not (gem.tags and gem.tags.lineage) and not families[family] then
			total = total + 1
			if total >= from and total <= last then
				local after = withGems(group, s.id, replace)
				if after then options[#options + 1] = { name = s.name, family = family, after = after } end
			end
		end
	end
	return { skill = activeGemName(group), replaces = replaceName, supports = #supports, options = options, total = total }
end

local function rankPassives(request)
	local maxCost = tonumber(request.maxCost) or 8
	local wanted = { }
	for _, id in ipairs(request.target or { }) do wanted[tonumber(id) or -1] = true end
	local asc = build.spec.curAscendClassName
	local options = { }
	for id, node in pairs(build.spec.nodes) do
		local kind = node.type
		-- The main tree; the build's own ascendancy only for the target's passives (its points are separate).
		local place = not node.ascendancyName or (node.ascendancyName == asc and wanted[id])
		if place and not node.alloc and (kind == "Notable" or kind == "Keystone") and node.path and #node.path > 0
			and (#node.path <= maxCost or (wanted[id] and #node.path <= 20)) then
			local add, path = { }, { }
			for _, n in ipairs(node.path) do
				add[n] = true
				path[#path + 1] = n.id
			end
			local ok, after = pcall(calculate, { addNodes = add })
			if ok then
				options[#options + 1] = { id = id, name = node.dn, keystone = kind == "Keystone" or nil, ascendancy = node.ascendancyName and true or nil,
					target = wanted[id] or nil, cost = #node.path, path = path, stats = node.sd or { }, after = after }
			end
		end
	end
	sort(options, function(a, b) return a.id < b.id end)
	return { options = options }
end

local function rankGear(request)
	local options = { }
	for _, g in ipairs(request.gear or { }) do
		local slotName = trim(g.slot)
		if build.itemsTab.slots[slotName] and trim(g.raw) ~= "" then
			local ok, item = pcall(new, "Item", g.raw)
			-- PoB's own slot rules: an off-hand must suit the weapon in the main hand. (A two-handed
			-- main hand already drops the off-hand in PoB's calculation.)
			if ok and item and item.base and build.itemsTab:IsItemValidForSlot(item, slotName) then
				local current = equipped(slotName)
				local measured, after = pcall(calculate, { repSlotName = slotName, repItem = item })
				if measured then
					options[#options + 1] = { slot = slotName, name = item.title or item.name, base = item.baseName, rarity = item.rarity,
						requiresLevel = item.requirements and item.requirements.level, replaces = current and (current.title or current.name) or nil, after = after }
				end
			end
		end
	end
	return { options = options }
end

local function rankFixes(request)
	local options = { }
	-- Each fix goes on a different piece, so they can all be done.
	local used = { }
	for _, fix in ipairs(request.fixes or { }) do
		local element = trim(fix.element)
		local amount = math.floor(tonumber(fix.amount) or 0)
		if amount > 0 and element ~= "" then
			local best, bestSlot, fewest
			for _, slotName in ipairs(FIX_SLOTS) do
				local item = equipped(slotName)
				if item and item.rarity ~= "UNIQUE" and item.rarity ~= "RELIC" and not used[slotName] then
					local has, count = false, 0
					for _, modLine in ipairs(item.explicitModLines or { }) do
						count = count + 1
						if modLine.line:find(element, 1, true) and modLine.line:find("Resist", 1, true) then has = true end
					end
					if not has and (not fewest or count < fewest) then best, bestSlot, fewest = item, slotName, count end
				end
			end
			if best then
				used[bestSlot] = true
				local line = "+" .. amount .. "% to " .. element .. " Resistance"
				local ok, item = pcall(new, "Item", (best:BuildRaw():gsub("%s+$", "")) .. "\n" .. line)
				if ok and item and item.base then
					local measured, after = pcall(calculate, { repSlotName = bestSlot, repItem = item })
					if measured then
						options[#options + 1] = { element = element, amount = amount, line = line, slot = bestSlot,
							name = best.title or best.name, base = best.baseName, after = after }
					end
				end
			end
		end
	end
	return { options = options }
end

-- { kind = "gems" | "passives" | "gear" | "fixes", ... } as JSON.
function poetool.rank(json)
	local request = dkjson.decode(json or "")
	if type(request) ~= "table" then error("rank expects a JSON object") end
	local result
	if request.kind == "gems" then result = rankGems(request)
	elseif request.kind == "passives" then result = rankPassives(request)
	elseif request.kind == "gear" then result = rankGear(request)
	elseif request.kind == "fixes" then result = rankFixes(request)
	else error("Unknown rank kind: " .. tostring(request.kind)) end
	result.before = calculate()
	return toJson(result)
end

-- Apply steps together (S1) -----------------------------------------------------------------
-- Applies several changes to the build at once, as PoB's own tabs would (allocate a passive with
-- its path, add a support to a skill, equip an item), recalculates, and returns PoB's numbers
-- before and after with the changed build's PoB code. Then it reloads the build as it was, so
-- nothing changes. Changes are { kind = "passive", id } | { kind = "gem", skill, add, remove } |
-- { kind = "item", slot, raw } | { kind = "fix", slot, line } (a mod line added to the equipped
-- item). Steps that can't be applied are listed in `skipped`.
local function applyChange(change)
	if change.kind == "passive" then
		local node = build.spec.nodes[tonumber(change.id) or -1]
		if not node then error("There's no passive " .. tostring(change.id) .. " on the tree.") end
		if node.alloc then return end
		if not node.path or #node.path == 0 then error((node.dn or "That passive") .. " can't be reached from your allocated passives.") end
		build.spec:AllocNode(node)
		build.spec:BuildAllDependsAndPaths()
	elseif change.kind == "gem" then
		local group = findGroup(change.skill)
		if not group then error("This build has no skill gems to change.") end
		local addId, addGem = findGem(change.add or "")
		if not addGem or not isSupport(addGem) then error("Path of Building doesn't know a support called \"" .. trim(change.add) .. "\".") end
		if trim(change.remove) ~= "" then
			local want = trim(change.remove):lower():gsub("%s+support$", "")
			for i, gem in ipairs(group.gemList) do
				local n = gem.gemData and gem.gemData.name and gem.gemData.name:lower():gsub("%s+support$", "")
				if n == want then table.remove(group.gemList, i) break end
			end
		end
		local supports = 0
		for _, gem in ipairs(group.gemList) do
			if isSupport(gem.gemData) then supports = supports + 1 end
			if gem.gemData and gem.gemData.name == addGem.name then return end
		end
		if supports >= 5 then error((activeGemName(group) or "That skill") .. " already has 5 supports, so " .. addGem.name .. " doesn't fit with the other steps.") end
		local added = { nameSpec = "", level = 1, quality = 0, enabled = true, enableGlobal1 = true, enableGlobal2 = true,
			count = 1, corrupted = false, corruptLevel = 0, gemId = addId }
		group.gemList[#group.gemList + 1] = added
		build.skillsTab:ProcessSocketGroup(group)
		added.level = build.skillsTab:ProcessGemLevel(added.gemData)
		build.skillsTab:ProcessSocketGroup(group)
	elseif change.kind == "item" then
		local slotName = trim(change.slot)
		if not build.itemsTab.slots[slotName] then error("There's no gear slot called \"" .. slotName .. "\".") end
		local ok, item = pcall(new, "Item", change.raw or "")
		if not ok or not item or not item.base then error("Path of Building couldn't read that item.") end
		if not build.itemsTab:IsItemValidForSlot(item, slotName) then error((item.title or item.name) .. " doesn't fit the " .. slotName .. " slot.") end
		build.itemsTab:AddItem(item, true)
		build.itemsTab.slots[slotName]:SetSelItemId(item.id)
		build.itemsTab:PopulateSlots()
	elseif change.kind == "fix" then
		local slotName = trim(change.slot)
		local current = equipped(slotName)
		if not current then error("Nothing is equipped in the " .. slotName .. " slot.") end
		local item = new("Item", (current:BuildRaw():gsub("%s+$", "")) .. "\n" .. trim(change.line))
		build.itemsTab:AddItem(item, true)
		build.itemsTab.slots[slotName]:SetSelItemId(item.id)
		build.itemsTab:PopulateSlots()
	else
		error("Unknown change kind: " .. tostring(change.kind))
	end
end

function poetool.apply(json)
	local request = dkjson.decode(json or "")
	if type(request) ~= "table" or type(request.changes) ~= "table" then error("apply expects { changes = [...] }") end
	local original = loadedXml or build:SaveDB("code")
	local before = headlineStats(build.calcsTab.mainOutput)
	local skipped = { }
	local ok, result = pcall(function()
		for i, change in ipairs(request.changes) do
			local applied, err = pcall(applyChange, change)
			if not applied then skipped[#skipped + 1] = { index = i, reason = tostring(err):gsub("^.-:%d+: ", "") } end
		end
		build.buildFlag = true
		runCallback("OnFrame")
		return {
			before = before,
			after = headlineStats(build.calcsTab.mainOutput),
			code = (common.base64.encode(Deflate(build:SaveDB("code"))):gsub("+", "-"):gsub("/", "_")),
			skipped = skipped,
		}
	end)
	-- Put the build back exactly as it was loaded, whatever happened.
	poetool.load_xml(original)
	if not ok then error(result) end
	return toJson(result)
end

-- Guide stages (M2, D29) ----------------------------------------------------------------------
-- Guides often hold several stages: PoB loadouts (a tree, item set and skill set with matching
-- names) or just several passive trees. stages lists them as PoB's loadout menu does; choose_stage
-- makes one active with PoB's own SetActiveLoadout (or SetActiveSpec) and returns that stage as a
-- PoB code, which the app opens like any paste. Then the build is put back as it was loaded.
local function loadoutNames()
	local names = { }
	local control = build.controls and build.controls.buildLoadouts
	for _, entry in ipairs(control and control.list or { }) do
		if type(entry) == "string" and not entry:find("^%^7%^7") and entry ~= "No Loadouts" then names[#names + 1] = entry end
	end
	return names
end

function poetool.stages()
	if build.SyncLoadouts then build:SyncLoadouts() end
	local specs = { }
	for id, spec in ipairs(build.treeTab.specList or { }) do
		specs[#specs + 1] = { id = id, title = spec.title or "Default", nodes = (function() local n = 0 for _ in pairs(spec.allocNodes or { }) do n = n + 1 end return n end)() }
	end
	local active = build.treeTab.specList[build.treeTab.activeSpec]
	return toJson({ loadouts = loadoutNames(), specs = specs, activeSpec = build.treeTab.activeSpec, activeTitle = active and active.title or "Default" })
end

function poetool.choose_stage(json)
	local request = dkjson.decode(json or "") or { }
	local original = loadedXml or build:SaveDB("code")
	local ok, result = pcall(function()
		if request.loadout then
			if build.SyncLoadouts then build:SyncLoadouts() end
			local loadout = build:GetLoadoutByName(request.loadout)
			if not loadout or not loadout.specId then error("There's no loadout called \"" .. tostring(request.loadout) .. "\".") end
			build:SetActiveLoadout(loadout)
		else
			local id = tonumber(request.spec)
			if not id or not build.treeTab.specList[id] then error("There's no passive tree " .. tostring(request.spec) .. " in this build.") end
			build.treeTab:SetActiveSpec(id)
		end
		build.buildFlag = true
		runCallback("OnFrame")
		return (common.base64.encode(Deflate(build:SaveDB("code"))):gsub("+", "-"):gsub("/", "_"))
	end)
	poetool.load_xml(original)
	if not ok then error(result) end
	return result
end

-- In-game Build Planner export (M1, D28) ------------------------------------------------------
-- The loaded build as a Build object of GGG's documented *.build format (developer docs, "Build
-- Planner (PoE2 only)", version 1, experimental): ascendancy, skills with their supports (gem ids
-- are BaseItemTypes ids, which PoB keeps as gemId), and gear slots (uniques by name, rares as
-- text). Passives are left out: the format wants PassiveSkills ids ("strength89"), which neither
-- PoB nor any source we may use maps from the tree's numeric ids.
local PLANNER_SLOTS = { ["Weapon 1"] = "Weapon1", ["Body Armour"] = "BodyArmour1", Boots = "Boots1", Helmet = "Helm1",
	Gloves = "Gloves1", Belt = "Belt1", ["Ring 1"] = "Ring1", ["Ring 2"] = "Ring2", Amulet = "Amulet1" }
local PLANNER_SLOT_ORDER = { "Weapon 1", "Helmet", "Body Armour", "Gloves", "Boots", "Belt", "Amulet", "Ring 1", "Ring 2" }

-- GGG's markup treats braces as tags: keep them out of plain text.
local function plannerText(s)
	return (tostring(s or ""):gsub("[{}<>]", ""))
end

function poetool.planner_build(json)
	local request = json and json ~= "" and dkjson.decode(json) or { }
	local spec = build.spec
	local class = spec.tree.classes[spec.curClassId]
	local ascendClass = class and class.classes and class.classes[spec.curAscendClassId]

	local skills = { }
	for _, group in ipairs(build.skillsTab.socketGroupList or { }) do
		if group.enabled ~= false and not group.source then
			local active, supports = nil, { }
			for _, gem in ipairs(group.gemList or { }) do
				local data = gem.gemData
				if gem.enabled ~= false and data and gem.gemId and gem.gemId:find("^Metadata/") then
					if isSupport(data) then
						supports[#supports + 1] = gem.gemId
					elseif not active and not (data.tags and data.tags.meta) then
						active = gem.gemId
					end
				end
			end
			if active then
				local skill = { id = active }
				if #supports > 0 then skill.support_skills = supports end
				skills[#skills + 1] = skill
			end
		end
	end

	local slots = { }
	for _, slotName in ipairs(PLANNER_SLOT_ORDER) do
		local item = equipped(slotName)
		if item then
			local entry = { inventory_id = PLANNER_SLOTS[slotName] }
			if item.rarity == "UNIQUE" or item.rarity == "RELIC" then
				entry.unique_name = item.title
			else
				local lines = { }
				for _, modLine in ipairs(item.explicitModLines or { }) do
					local line = plainModLine(modLine, item)
					if line then lines[#lines + 1] = plannerText(line) end
				end
				entry.additional_text = "<silver>{" .. plannerText(item.baseName or item.name) .. "}"
					.. (#lines > 0 and "\n<grey>{" .. concat(lines, "\n") .. "}" or "")
			end
			slots[#slots + 1] = entry
		end
	end

	local out = {
		name = plannerText(request.name ~= nil and request.name or ((spec.curAscendClassName ~= "None" and spec.curAscendClassName or spec.curClassName) .. " build")),
		author = "POETool",
		description = plannerText(request.description or "Exported by POETool from a Path of Building code. Passives aren't included: follow the tree in Path of Building."),
		skills = skills,
		inventory_slots = slots,
	}
	if ascendClass and ascendClass.internalId then out.ascendancy = ascendClass.internalId end
	return toJson(out)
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

-- The game shows "Item Level: N" under an item's properties; PoB's tooltip leaves it out. It goes
-- just before the separator above the requirements, or after the name when there's none.
local function withItemLevel(lines, item)
	if not item.itemLevel or item.itemLevel <= 0 then return lines end
	local line = { size = 16, text = "^x7F7F7FItem Level: ^7" .. item.itemLevel }
	for i, l in ipairs(lines) do
		if l.text and StripEscapes(l.text):match("^%s*Requires ") then
			local at = (lines[i - 1] and lines[i - 1].separator) and i - 1 or i
			table.insert(lines, at, line)
			return lines
		end
	end
	for i, l in ipairs(lines) do
		if l.separator then
			table.insert(lines, i + 1, line)
			table.insert(lines, i + 2, { separator = true })
			return lines
		end
	end
	return lines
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
	return { lines = withItemLevel(tooltipLines(tooltip), item), header = tooltip.tooltipHeader or nil,
		item = { name = item.title or item.name, base = item.baseName, rarity = item.rarity } }
end

-- The item a gear step would leave in its slot, with PoB's comparison against what's equipped:
-- { kind = "item", slot, raw } (a new item) or { kind = "fix", slot, line } (a mod line added to
-- the equipped item), as in apply. The item is never added to the build.
local function changeTooltip(change)
	local itemsTab = build.itemsTab
	local slotName = trim(tostring(change and change.slot or ""))
	local slot = itemsTab.slots[slotName]
	if not slot then error("There's no gear slot called \"" .. slotName .. "\".") end
	local raw
	if change.kind == "item" then
		raw = change.raw or ""
	elseif change.kind == "fix" then
		local current = equipped(slotName)
		if not current then error("Nothing is equipped in the " .. slotName .. " slot.") end
		raw = (current:BuildRaw():gsub("%s+$", "")) .. "\n" .. trim(change.line or "")
	else
		error("Unknown change kind: " .. tostring(change.kind))
	end
	local ok, item = pcall(new, "Item", raw)
	if not ok or not item or not item.base then error("Path of Building couldn't read that item.") end
	local tooltip = new("Tooltip")
	local slotOnly = main.slotOnlyTooltips
	main.slotOnlyTooltips = true
	local shown, err = pcall(itemsTab.AddItemTooltip, itemsTab, tooltip, item, slot)
	main.slotOnlyTooltips = slotOnly
	if not shown then error(err, 0) end
	return { lines = withItemLevel(tooltipLines(tooltip), item), header = tooltip.tooltipHeader or nil,
		item = { name = item.title or item.name, base = item.baseName, rarity = item.rarity } }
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

-- { kind = "node", id } | { kind = "item", slot } | { kind = "gem", group, name } |
-- { kind = "change", change = { kind = "item", slot, raw } | { kind = "fix", slot, line } } as JSON.
function poetool.tooltip(json)
	local request = dkjson.decode(json)
	if type(request) ~= "table" then error("tooltip expects a JSON object") end
	local result
	if request.kind == "node" then result = nodeTooltip(request.id)
	elseif request.kind == "item" then result = itemTooltip(request.slot)
	elseif request.kind == "gem" then result = gemTooltipFor(request.group, request.name)
	elseif request.kind == "change" then result = changeTooltip(request.change)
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

-- The character check-up: mistakes PoB's own numbers and data show exactly, which no single
-- upgrade fixes. Read-only. Each condition is PoB's (its stat sidebar warnings and its gem levels);
-- the app writes the sentences.
local ATTRIBUTES = { { "Str", "Strength" }, { "Dex", "Dexterity" }, { "Int", "Intelligence" } }
local COST_WARNINGS = { Life = "LifeCostWarningList", Mana = "ManaCostWarningList", ["Energy Shield"] = "ESCostWarningList" }

function poetool.checkup()
	local out = build.calcsTab.mainOutput or { }
	local checks = { }
	local function add(check) checks[#checks + 1] = check end

	-- Attribute requirements (PoB: "You do not meet the Strength requirement of ...").
	for _, attr in ipairs(ATTRIBUTES) do
		local need, have = out["Req" .. attr[1]], out[attr[1]]
		if type(need) == "number" and type(have) == "number" and need > have then
			local src, from = out["Req" .. attr[1] .. "Item"], nil
			if type(src) == "table" then
				if src.source == "Item" and src.sourceItem then from = src.sourceItem.name
				elseif src.source == "Gem" and src.sourceGem then from = src.sourceGem.nameSpec
				elseif src.source == "Support Gems" then from = "support gems" end
			end
			add({ kind = "attribute", attribute = attr[2], need = need, have = have, from = from })
		end
	end

	-- Reservations and costs PoB flags as impossible.
	if type(out.SpiritUnreserved) == "number" and out.SpiritUnreserved < 0 then
		add({ kind = "reserved", pool = "Spirit", over = -out.SpiritUnreserved })
	end
	if type(out.ManaUnreserved) == "number" and out.ManaUnreserved < 0 then
		add({ kind = "reserved", pool = "Mana", over = -out.ManaUnreserved })
	end
	if type(out.LifeUnreserved) == "number" and out.LifeUnreserved <= 0 and (out.Life or 0) > 0 then
		add({ kind = "reserved", pool = "Life", over = 1 - out.LifeUnreserved })
	end
	for pool, key in pairs(COST_WARNINGS) do
		local list = out[key]
		if type(list) == "table" and #list > 0 then
			local skills = { }
			for i, name in ipairs(list) do skills[i] = tostring(name) end
			add({ kind = "cost", pool = pool, skills = skills })
		end
	end

	-- Slower than normal, usually from armour or a heavy weapon.
	if type(out.EffectiveMovementSpeedMod) == "number" and out.EffectiveMovementSpeedMod < 0.995 then
		add({ kind = "movement", speed = out.EffectiveMovementSpeedMod })
	end

	-- Skill gems well below the level this character can use (PoB's own "character level" gem level).
	local level = build.characterLevel or 1
	for _, group in ipairs(build.skillsTab.socketGroupList or { }) do
		if group.enabled ~= false and not group.source then
			for _, gem in ipairs(group.gemList or { }) do
				local gemData = gem.gemData
				local granted = gemData and gemData.grantedEffect
				if gem.enabled ~= false and granted and not granted.support and granted.levels and type(gem.level) == "number" then
					local top = gemData.naturalMaxLevel or #granted.levels
					if not granted.levels[top] then top = #granted.levels end
					local usable = 1
					for l = top, 1, -1 do
						if granted.levels[l] and (granted.levels[l].levelRequirement or 0) <= level then usable = l break end
					end
					if usable - gem.level >= 3 then
						add({ kind = "gem", skill = gemData.name, gemLevel = gem.level, usable = usable,
							main = group == build.skillsTab.socketGroupList[build.mainSocketGroup] })
					end
				end
			end
		end
	end
	return toJson(checks)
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

-- Build tools only (tools/pipeline/extract-tree.mjs): run a Lua snippet inside the engine and return
-- its result. The web app can't reach it: the worker exposes a fixed list of methods, not this one.
function poetool.eval(code)
	local fn = assert((loadstring or load)(code, "=eval"))
	return tostring(fn())
end

-- Calls that leave a lot of garbage behind. PoB's GC pause (400) lets the Lua heap reach about
-- twice its live size before collecting, and WebAssembly memory never shrinks, so a phone keeps
-- that peak. A full collection after these calls keeps the peak at ~320 MB instead of ~550 MB,
-- for ~10% more engine time (docs/m0-report.md). It doesn't change any number.
local COLLECT_AFTER = { load_code = true, load_xml = true, rank = true, apply = true }

function poetool_call(name, payload)
	local fn = poetool[name]
	if not fn then error("unknown poetool call: " .. tostring(name)) end
	local result = fn(payload)
	if COLLECT_AFTER[name] then collectgarbage("collect") end
	return result
end

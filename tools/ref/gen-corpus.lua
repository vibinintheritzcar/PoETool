-- Generates the synthetic golden corpus: one build per ascendancy (plus extras), with a
-- deterministic tree, a main skill compatible with the weapon, supports and rare gear.
-- Runs on the reference runtime (native LuaJIT) only; the output XML files are committed.
-- Usage (cwd = vendor/pob2/src):  luajit gen-corpus.lua <host.lua> <outDir>
--
-- Synthetic builds exercise the mod parser, tree, gems and defence/offence calcs across
-- every class. They complement (not replace) real-world builds, which come later.

local hostPath, outDir = arg[1], arg[2]
assert(hostPath and outDir, "usage: gen-corpus.lua <host.lua> <outDir>")
dofile(hostPath)

-- Park-Miller PRNG: exact in doubles, identical on every runtime.
local seed = 1
local function rand(n) seed = (seed * 16807) % 2147483647; return seed % n + 1 end

local function sortedKeys(t, cmp)
	local keys = { }
	for k in pairs(t) do keys[#keys + 1] = k end
	table.sort(keys, cmp)
	return keys
end

local function slug(s) return (s:lower():gsub("[^%w]+", "-"):gsub("^-+", ""):gsub("-+$", "")) end

-- Scenarios: class, ascendancy (nil = none), main hand, off hand, skill kind
local scenarios = {
	{ "Witch", "Infernalist", "Wand", "Focus", "spell" },
	{ "Witch", "Blood Mage", "Wand", nil, "spell" },
	{ "Witch", "Lich", "Staff", nil, "spell" },
	{ "Witch", "Abyssal Lich", "Sceptre", "Focus", "minion" },
	{ "Witch", nil, "Sceptre", "Shield", "minion" },
	{ "Ranger", "Deadeye", "Bow", "Quiver", "attack" },
	{ "Ranger", "Pathfinder", "Bow", "Quiver", "attack" },
	{ "Ranger", nil, "Spear", "Shield", "attack" },
	{ "Warrior", "Titan", "Two Hand Mace", nil, "attack" },
	{ "Warrior", "Warbringer", "One Hand Mace", "Shield", "attack" },
	{ "Warrior", "Smith of Kitava", "Two Hand Mace", nil, "attack" },
	{ "Warrior", nil, "One Hand Mace", "Shield", "attack" },
	{ "Sorceress", "Stormweaver", "Staff", nil, "spell" },
	{ "Sorceress", "Chronomancer", "Wand", "Focus", "spell" },
	{ "Sorceress", "Disciple of Varashta", "Staff", nil, "spell" },
	{ "Huntress", "Amazon", "Spear", "Shield", "attack" },
	{ "Huntress", "Spirit Walker", "Spear", nil, "attack" },
	{ "Huntress", "Ritualist", "Spear", "Shield", "attack" },
	{ "Mercenary", "Tactician", "Crossbow", nil, "attack" },
	{ "Mercenary", "Witchhunter", "Crossbow", nil, "attack" },
	{ "Mercenary", "Gemling Legionnaire", "Crossbow", nil, "attack" },
	{ "Monk", "Martial Artist", "Warstaff", nil, "attack" },
	{ "Monk", "Invoker", "Warstaff", nil, "attack" },
	{ "Monk", "Acolyte of Chayula", "Warstaff", nil, "attack" },
	{ "Druid", "Oracle", "Talisman", nil, "attack" },
	{ "Druid", "Shaman", "Staff", nil, "spell" },
	{ "Druid", nil, "Staff", nil, "spell" },
}

local slotMods = {
	weaponAttack = { "40% increased Physical Damage", "Adds 12 to 24 Physical Damage", "12% increased Attack Speed", "+1.5% to Critical Hit Chance", "Adds 8 to 15 Fire Damage" },
	weaponSpell = { "60% increased Spell Damage", "+2 to Level of all Spell Skills", "30% increased Fire Damage", "30% increased Lightning Damage", "25% increased Critical Hit Chance for Spells" },
	weaponMinion = { "+2 to Level of all Minion Skills", "30% increased Minion Damage", "+30 to Spirit", "Minions have 20% increased maximum Life" },
	armour = { "+80 to maximum Life", "+35% to Fire Resistance", "+35% to Cold Resistance", "+35% to Lightning Resistance", "+15% to Chaos Resistance", "40% increased Armour", "+40 to maximum Energy Shield" },
	jewellery = { "+60 to maximum Life", "+30% to Fire Resistance", "+30% to Cold Resistance", "+30% to Lightning Resistance", "+20 to Strength", "+20 to Dexterity", "+20 to Intelligence", "+150 to Accuracy Rating" },
	boots = { "25% increased Movement Speed", "+70 to maximum Life", "+30% to Cold Resistance" },
}

local gearSlots = {
	{ "Body Armour", "armour" }, { "Helmet", "armour" }, { "Gloves", "armour" }, { "Boots", "boots" },
	{ "Amulet", "jewellery" }, { "Ring", "jewellery" }, { "Ring", "jewellery" }, { "Belt", "jewellery" },
}

local function pickBase(baseType, subType)
	local candidates = { }
	for name, base in pairs(data.itemBases) do
		local level = base.req and base.req.level or 1
		local typeOk = (subType and base.type == "Staff" and base.subType == subType)
			or (not subType and base.type == baseType and base.subType ~= "Warstaff")
		if typeOk and level <= 70 and not name:find("Demigod") then
			candidates[#candidates + 1] = { name = name, level = level }
		end
	end
	assert(#candidates > 0, "no base for " .. baseType)
	table.sort(candidates, function(a, b) if a.level ~= b.level then return a.level > b.level end return a.name < b.name end)
	return candidates[rand(math.min(6, #candidates))].name
end

local function pickMods(pool, count)
	local chosen, used = { }, { }
	while #chosen < math.min(count, #pool) do
		local i = rand(#pool)
		if not used[i] then used[i] = true; chosen[#chosen + 1] = pool[i] end
	end
	return chosen
end

local function addItem(baseName, mods)
	local raw = "Rarity: RARE\nCorpus Item\n" .. baseName .. "\nItem Level: 80\n" .. table.concat(mods, "\n")
	build.itemsTab:CreateDisplayItemFromRaw(raw)
	build.itemsTab:AddDisplayItem()
end

local function skillCandidates(weaponType, kind)
	local list = { }
	for _, gem in pairs(data.gems) do
		local skill = data.skills[gem.grantedEffectId]
		local tags = gem.tags or { }
		local nameOk = gem.name:match("^[ %a':]+$")
		local excluded = tags.trigger or tags.meta or tags.buff or tags.warcry or tags.aura or tags.herald or tags.curse or tags.mark or tags.channelling
		if gem.gemType ~= "Support" and skill and nameOk and not excluded then
			local ok
			if kind == "attack" then
				local weapon = weaponType == "Warstaff" and "Staff" or weaponType
				ok = tags.attack and skill.weaponTypes and skill.weaponTypes[weapon]
			elseif kind == "spell" then
				ok = tags.spell and not skill.weaponTypes and not tags.minion
			elseif kind == "minion" then
				ok = tags.minion and not tags.companion
			end
			if ok then list[#list + 1] = gem end
		end
	end
	table.sort(list, function(a, b) return a.name < b.name end)
	return list
end

local supports = { }
for _, gem in pairs(data.gems) do
	if gem.gemType == "Support" and gem.name:match("^[ %a':]+$") then supports[#supports + 1] = gem end
end
table.sort(supports, function(a, b) return a.name < b.name end)

local function findClass(name)
	for _, id in ipairs(sortedKeys(build.spec.tree.classes)) do
		local class = build.spec.tree.classes[id]
		if class.name == name then
			if true then return id, class end
		end
	end
	error("class not found: " .. name)
end

local function allocateTree(ascendancyName)
	local spec = build.spec
	-- 10 notables, each picked among the 4 nearest reachable ones
	for _ = 1, 10 do
		local options = { }
		for _, id in ipairs(sortedKeys(spec.nodes)) do
			local node = spec.nodes[id]
			if node.type == "Notable" and not node.alloc and not node.ascendancyName and node.path and #node.path > 0 and #node.path <= 12 then
				options[#options + 1] = node
			end
		end
		if #options == 0 then break end
		table.sort(options, function(a, b) if #a.path ~= #b.path then return #a.path < #b.path end return a.id < b.id end)
		spec:AllocNode(options[rand(math.min(4, #options))])
	end
	-- Up to 4 ascendancy notables
	if ascendancyName then
		for _ = 1, 4 do
			local options = { }
			for _, id in ipairs(sortedKeys(spec.nodes)) do
				local node = spec.nodes[id]
				if node.ascendancyName == ascendancyName and node.type == "Notable" and not node.alloc and node.path and #node.path > 0 then
					options[#options + 1] = node
				end
			end
			if #options == 0 then break end
			table.sort(options, function(a, b) return a.id < b.id end)
			spec:AllocNode(options[rand(#options)])
		end
	end
end

local function dpsOf(output)
	local minion = type(output.Minion) == "table" and output.Minion.TotalDPS or 0
	return math.max(output.CombinedDPS or 0, output.TotalDPS or 0, minion)
end

local function generate(index, sc)
	local className, ascName, mainHand, offHand, kind = sc[1], sc[2], sc[3], sc[4], sc[5]
	local candidates = skillCandidates(mainHand, kind)
	assert(#candidates > 0, "no skills for " .. mainHand .. " " .. kind)
	local start = rand(#candidates)
	for attempt = 0, math.min(#candidates, 15) - 1 do
		local gem = candidates[(start + attempt - 1) % #candidates + 1]
		newBuild()
		build.characterLevelAutoMode = false
		build.characterLevel = 90
		local classId, class = findClass(className)
		build.spec:SelectClass(classId)
		if ascName then
			for _, ascId in ipairs(sortedKeys(class.classes)) do
				if class.classes[ascId].name == ascName then build.spec:SelectAscendClass(ascId) end
			end
		end
		allocateTree(ascName)

		local weaponPool = kind == "attack" and slotMods.weaponAttack or kind == "minion" and slotMods.weaponMinion or slotMods.weaponSpell
		addItem(mainHand == "Warstaff" and pickBase("Staff", "Warstaff") or pickBase(mainHand), pickMods(weaponPool, 4))
		if offHand then addItem(pickBase(offHand), pickMods(slotMods.armour, 3)) end
		for _, slot in ipairs(gearSlots) do addItem(pickBase(slot[1]), pickMods(slotMods[slot[2]], 4)) end

		local lines = { string.format("%s %d/0  1", gem.name, math.min(gem.naturalMaxLevel or 20, 20)) }
		for _ = 1, 3 do
			local support = supports[rand(#supports)]
			lines[#lines + 1] = string.format("%s %d/0  1", support.name, support.naturalMaxLevel or 1)
		end
		build.skillsTab:PasteSocketGroup(table.concat(lines, "\n"))
		build.mainSocketGroup = 1
		runCallback("OnFrame")

		local xml = build:SaveDB("code")
		-- Validate the saved build the same way the parity run will load it.
		newBuild()
		loadBuildFromXML(xml)
		local dps = dpsOf(build.calcsTab.mainOutput)
		if dps > 0 then
			local name = string.format("%02d-%s-%s-%s", index, slug(className), slug(ascName or "none"), slug(gem.name))
			local f = assert(io.open(outDir .. "/" .. name .. ".xml", "wb"))
			f:write(xml)
			f:close()
			print(string.format("%-60s DPS %.1f", name, dps))
			return true
		end
	end
	print("FAILED to find a working skill for scenario " .. index)
	return false
end

for i, sc in ipairs(scenarios) do
	seed = 1000 + i * 7919
	generate(i, sc)
end

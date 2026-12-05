-- Reference driver: runs builds through PoB2 on native LuaJIT (inside PoB2's test image).
-- Usage (cwd = vendor/pob2/src):
--   luajit native-driver.lua <host.lua> <outDir> [build1.xml build2.xml ...]
-- Writes <outDir>/<name>.json per build and <outDir>/_timings.json.

local hostPath, outDir = arg[1], arg[2]
assert(hostPath and outDir, "usage: native-driver.lua <host.lua> <outDir> [builds...]")

local clock = os.clock
local t0 = clock()
dofile(hostPath)
local timings = { bootMs = (clock() - t0) * 1000, builds = { } }

local function readFile(path)
	local f = assert(io.open(path, "rb"))
	local s = f:read("*a")
	f:close()
	return s
end

local function writeFile(path, s)
	local f = assert(io.open(path, "wb"))
	f:write(s)
	f:close()
end

writeFile(outDir .. "/_info.json", poetool.info())

for i = 3, #arg do
	local path = arg[i]
	local name = path:match("([^/\\]+)%.xml$")
	local t1 = clock()
	local ok, err = pcall(poetool.load_xml, readFile(path))
	local loadMs = (clock() - t1) * 1000
	if ok then
		writeFile(outDir .. "/" .. name .. ".json", poetool.output())
	else
		writeFile(outDir .. "/" .. name .. ".error.txt", tostring(err))
	end
	timings.builds[#timings.builds + 1] = string.format('{"name":"%s","loadMs":%.3f,"ok":%s}', name, loadMs, tostring(ok))
	print(string.format("%-40s %8.1f ms %s", name, loadMs, ok and "" or ("ERROR " .. tostring(err))))
end

writeFile(outDir .. "/_timings.json", string.format('{"runtime":%q,"bootMs":%.3f,"builds":[%s]}',
	POETOOL_RUNTIME, timings.bootMs, table.concat(timings.builds, ",")))
print(string.format("boot %.1f ms (%s)", timings.bootMs, POETOOL_RUNTIME))

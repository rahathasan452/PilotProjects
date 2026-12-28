-- In-mpv interactive quality switcher
-- Hotkeys: Alt+q or F2 (NOTE: lowercase 'q' stays mpv's built-in quit key!)
local mp = require 'mp'
local utils = require 'mp.utils'

local menu_open = false
local menu_items = {}
local menu_index = 1
local menu_mode = "track" -- "track" or "ytdl"
local timer = nil

local YTDL_PRESETS = {
    { label = "Best (up to 4K / 2160p)", fmt = "bestvideo[height<=2160]+bestaudio/best[height<=2160]/best" },
    { label = "1080p Full HD",           fmt = "bestvideo[height<=1080]+bestaudio/best[height<=1080]/best" },
    { label = "720p HD",                 fmt = "bestvideo[height<=720]+bestaudio/best[height<=720]/best" },
    { label = "480p SD",                 fmt = "bestvideo[height<=480]+bestaudio/best[height<=480]/best" },
    { label = "360p Low",                fmt = "bestvideo[height<=360]+bestaudio/best[height<=360]/best" },
}

local function build_items()
    local tracks = mp.get_property_native("track-list") or {}
    local video_tracks = {}
    for _, t in ipairs(tracks) do
        if t.type == "video" then
            table.insert(video_tracks, t)
        end
    end

    if #video_tracks > 1 then
        menu_mode = "track"
        table.sort(video_tracks, function(a, b)
            local ha = a["demux-h"] or 0
            local hb = b["demux-h"] or 0
            if ha ~= hb then return ha > hb end
            return (a["demux-bitrate"] or 0) > (b["demux-bitrate"] or 0)
        end)
        local items = {}
        local active_idx = 1
        for i, t in ipairs(video_tracks) do
            local res = ""
            if t["demux-w"] and t["demux-h"] then
                res = string.format("%dx%d", t["demux-w"], t["demux-h"])
            elseif t["demux-h"] then
                res = string.format("%dp", t["demux-h"])
            else
                res = t.title or ("Video #" .. tostring(t.id))
            end
            local br = ""
            if t["demux-bitrate"] and t["demux-bitrate"] > 0 then
                br = string.format(" · %.1f Mbps", t["demux-bitrate"] / 1000000)
            end
            local mark = t.selected and " [ACTIVE]" or ""
            if t.selected then active_idx = i end
            table.insert(items, { label = res .. br .. mark, vid = t.id })
        end
        return items, active_idx
    end

    menu_mode = "ytdl"
    local cur_fmt = mp.get_property("ytdl-format") or ""
    local items = {}
    local active_idx = 2
    for i, p in ipairs(YTDL_PRESETS) do
        local mark = (cur_fmt == p.fmt) and " [ACTIVE]" or ""
        if cur_fmt == p.fmt then active_idx = i end
        table.insert(items, { label = p.label .. mark, fmt = p.fmt })
    end
    return items, active_idx
end

local function render_menu()
    local title = menu_mode == "track" and "Quality Switcher (HLS / Multi-track)" or "Quality Switcher (yt-dlp reload)"
    local lines = { title, "────────────────────────────────────────" }
    for i, item in ipairs(menu_items) do
        local prefix = (i == menu_index) and "▶ " or "  "
        table.insert(lines, string.format("%s%d. %s", prefix, i, item.label))
    end
    table.insert(lines, "────────────────────────────────────────")
    table.insert(lines, "Up/Down · Enter · 1-9 · Esc to close")
    mp.osd_message(table.concat(lines, "\n"), 8)
end

local function close_menu()
    if not menu_open then return end
    menu_open = false
    if timer then
        timer:kill()
        timer = nil
    end
    mp.remove_key_binding("qs-up")
    mp.remove_key_binding("qs-down")
    mp.remove_key_binding("qs-enter")
    mp.remove_key_binding("qs-esc")
    for i = 1, 9 do
        mp.remove_key_binding("qs-num-" .. i)
    end
    mp.osd_message("", 0)
end

local function apply_choice(idx)
    local item = menu_items[idx]
    if not item then return end
    close_menu()

    if menu_mode == "track" then
        mp.set_property_number("vid", item.vid)
        mp.osd_message("Switched quality: " .. item.label:gsub(" %[ACTIVE%]", ""), 2.5)
        return
    end

    local path = mp.get_property("path")
    local pos = mp.get_property_number("time-pos") or 0
    mp.set_property("ytdl-format", item.fmt)
    mp.osd_message("Reloading at " .. item.label:gsub(" %[ACTIVE%]", "") .. "...", 3)
    if path and path ~= "" then
        local cmd = { name = "loadfile", url = path, flags = "replace" }
        if pos > 2 then
            cmd.options = "start=" .. string.format("%.0f", pos)
        end
        mp.command_native(cmd)
    end
end

local function reset_timer()
    if timer then timer:kill() end
    timer = mp.add_timeout(8, close_menu)
end

local function open_menu()
    if menu_open then
        close_menu()
        return
    end
    menu_items, menu_index = build_items()
    if #menu_items == 0 then
        mp.osd_message("No alternate qualities found.", 2)
        return
    end
    menu_open = true
    render_menu()
    reset_timer()

    mp.add_forced_key_binding("UP", "qs-up", function()
        menu_index = ((menu_index - 2) % #menu_items) + 1
        render_menu()
        reset_timer()
    end, { repeatable = true })

    mp.add_forced_key_binding("DOWN", "qs-down", function()
        menu_index = (menu_index % #menu_items) + 1
        render_menu()
        reset_timer()
    end, { repeatable = true })

    mp.add_forced_key_binding("ENTER", "qs-enter", function()
        apply_choice(menu_index)
    end)

    mp.add_forced_key_binding("ESC", "qs-esc", close_menu)

    for i = 1, math.min(9, #menu_items) do
        local n = i
        mp.add_forced_key_binding(tostring(n), "qs-num-" .. n, function()
            apply_choice(n)
        end)
    end
end

mp.add_key_binding("Alt+q", "quality-switcher-altq", open_menu)
mp.add_key_binding("F2", "quality-switcher-f2", open_menu)

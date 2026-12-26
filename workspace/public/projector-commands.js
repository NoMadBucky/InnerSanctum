// The button list doubles as the server's allowlist. No raw key codes,
// device names, command strings, deep links or coordinates from a client.
export const keys = {
  DPAD_UP: 'Up', DPAD_LEFT: 'Left', DPAD_CENTER: 'OK', DPAD_RIGHT: 'Right', DPAD_DOWN: 'Down',
  BACK: 'Back', HOME: 'Home screen', MENU: 'Menu', SETTINGS: 'Settings', SEARCH: 'Search',
  ALL_APPS: 'Apps', APP_SWITCH: 'Switch apps', INFO: 'Info', GUIDE: 'Guide', CAPTIONS: 'Captions',
  VOLUME_DOWN: 'Volume −', VOLUME_MUTE: 'Mute / unmute', VOLUME_UP: 'Volume +',
  MEDIA_PLAY: 'Play', MEDIA_PAUSE: 'Pause', MEDIA_PLAY_PAUSE: 'Play / pause', MEDIA_STOP: 'Stop',
  MEDIA_NEXT: 'Next', MEDIA_PREVIOUS: 'Previous', MEDIA_REWIND: 'Rewind', MEDIA_FAST_FORWARD: 'Fast forward',
  MEDIA_SKIP_FORWARD: 'Skip ahead', MEDIA_SKIP_BACKWARD: 'Skip back', MEDIA_AUDIO_TRACK: 'Audio track',
  MEDIA_TOP_MENU: 'Media menu', MEDIA_STEP_BACKWARD: 'Frame back', MEDIA_STEP_FORWARD: 'Frame forward',
  POWER: 'Toggle power', SLEEP: 'Sleep', WAKEUP: 'Wake', TV_INPUT: 'Input menu',
  TV_INPUT_HDMI_1: 'HDMI 1', TV_INPUT_HDMI_2: 'HDMI 2', TV_INPUT_HDMI_3: 'HDMI 3', TV_INPUT_HDMI_4: 'HDMI 4',
  BRIGHTNESS_DOWN: 'Brightness −', BRIGHTNESS_UP: 'Brightness +', TV_ZOOM_MODE: 'Zoom mode', '3D_MODE': '3D mode',
  CHANNEL_UP: 'Channel +', CHANNEL_DOWN: 'Channel −', LAST_CHANNEL: 'Last channel',
  PAGE_UP: 'Page up', PAGE_DOWN: 'Page down', DEL: 'Backspace', ENTER: 'Enter', CLEAR: 'Clear', PERIOD: 'Decimal point',
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, String(i)])),
}

export const tvApps = { Plex: 'com.plexapp.android', HDHomeRun: 'com.silicondust.view' }

export const mediaTypes = ['video/mp4', 'video/webm', 'application/x-mpegURL', 'audio/mpeg',
  'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/flac', 'image/jpeg', 'image/png', 'image/webp']

export function confirmation(action, value) {
  if (['POWER', 'SLEEP', 'WAKEUP', 'wakeLan', 'MEDIA_STOP', 'stop', 'quit', 'load', 'launch', 'tour', 'movieNight', 'channel'].includes(action)
      || action.startsWith('TV_INPUT') || (['volume', 'stream_volume'].includes(action) && value > 50)) return true
  return false
}

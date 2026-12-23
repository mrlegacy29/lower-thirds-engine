{
  "targets": [
    { "target_name": "ndi", "sources": ["ndi.c"], "defines": ["NAPI_VERSION=8"] },
    { "target_name": "fakendi", "type": "shared_library", "win_delay_load_hook": "false", "sources": ["fake_ndi.c"] }
  ]
}

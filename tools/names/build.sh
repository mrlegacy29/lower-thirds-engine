#!/bin/zsh
# The moving plates of the name looks (overlays/names): four loops of 24 seconds that join without a jump, and the medallion.
# On a Mac: tools/names/build.sh  (clang, the app's own ffmpeg in vendor/, Google Chrome for the medallion)
cd "${0:A:h}/../.."; T=$(mktemp -d); FF=vendor/ffmpeg/mac/ffmpeg; [ -x $FF ] || FF=ffmpeg; O=overlays/names; mkdir -p $O
clang -O3 -ffast-math -o $T/loop tools/names/plates.c || exit 1
for i in "0 waves" "1 aurora" "2 gold-dust" "3 ember"; do set -- ${=i}
  $T/loop $1 1440 208 24 30 | $FF -v error -y -f rawvideo -pix_fmt rgb48le -s 1440x208 -r 30 -i - -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709" -c:v libx264 -preset slow -crf 19 -x264-params "aq-mode=3:keyint=60" -movflags +faststart -an $O/$2.mp4 &
done; wait
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --user-data-dir=$T/c --allow-file-access-from-files --default-background-color=00000000 --window-size=376,376 --screenshot=$PWD/$O/medallion.png "file://$PWD/tools/names/medallion.html" 2>/dev/null
rm -rf $T; ls -la $O

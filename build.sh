# runs on Vercel only: minifies in place in the build copy
set -e
npx -y esbuild@0.25.10 js/*.js css/*.css cab/js/*.js cab/css/*.css --minify --outbase=. --outdir=. --allow-overwrite
npx -y esbuild@0.25.10 vendor/lenis-1.3.30.mjs --minify --allow-overwrite --outfile=vendor/lenis-1.3.30.mjs
npx -y esbuild@0.25.10 vendor/three-187/build/*.js --minify --outdir=vendor/three-187/build --allow-overwrite

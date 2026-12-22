FROM nginx:stable-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
COPY --from=webconfig nginx.conf /etc/nginx/nginx.conf
WORKDIR /srv/story
COPY index.html poem.html join.html join.css story.css story.js theatre.js ink.js ./
COPY trip.html trip.css trip.js itinerary.js chat.js album.js family-map.js guide.js atlas.js map-zoom.js terrain.js waves.js ocean.js wave-chart.js clouds.js sky.js wildlife.js games.js surf-game.js relief.wasm coast.svg ./
COPY assets/join.png ./assets/
COPY assets/stage.json assets/*.webp assets/icon.png assets/paper.png assets/cover.jpg assets/morning-song.mp3 ./assets/
COPY assets/fledglings.mp3 assets/partners.mp3 assets/grandchildren.mp3 ./assets/
COPY assets/fonts/*.woff2 assets/fonts/*-OFL.txt ./assets/fonts/
USER nginx
ENTRYPOINT ["nginx", "-g", "daemon off;"]

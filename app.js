(() => {
    const SPARKLE_NS = "http://www.andymatuschak.org/xml-namespaces/sparkle";

    const readSparkleTag = (item, localName) => {
        const namespaced = item.getElementsByTagNameNS(SPARKLE_NS, localName);
        if (namespaced.length > 0 && namespaced[0].textContent) {
            return namespaced[0].textContent.trim();
        }
        const prefixed = item.getElementsByTagName(`sparkle:${localName}`);
        return prefixed.length > 0 ? prefixed[0].textContent.trim() : "";
    };

    const pickLatestRelease = (xmlDoc) => {
        const items = Array.from(xmlDoc.querySelectorAll("item"));
        if (items.length === 0) return null;

        return items
            .map((item) => {
                const enclosure = item.querySelector("enclosure");
                const build = Number.parseInt(readSparkleTag(item, "version") || "0", 10);
                const shortVersion =
                    readSparkleTag(item, "shortVersionString") ||
                    item.querySelector("title")?.textContent?.trim() ||
                    "1.0";
                const minOS = readSparkleTag(item, "minimumSystemVersion") || "14.0";
                const pubDate = item.querySelector("pubDate")?.textContent?.trim() || "";
                const url = enclosure?.getAttribute("url") || "";
                const length = Number.parseInt(enclosure?.getAttribute("length") || "0", 10);
                return { build, shortVersion, minOS, pubDate, url, length };
            })
            .filter((release) => release.url)
            .sort((a, b) => b.build - a.build)[0] || null;
    };

    const loadLatestRelease = async () => {
        const links = document.querySelectorAll("[data-download-link]");
        const heroLabel = document.querySelector("#heroDownloadBtn .btn-label");
        const metaEl = document.getElementById("releaseMeta");

        try {
            const response = await fetch("appcast.xml", { cache: "no-store" });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const xmlText = await response.text();
            const xmlDoc = new DOMParser().parseFromString(xmlText, "text/xml");
            const latest = pickLatestRelease(xmlDoc);
            if (!latest) throw new Error("No valid release found in appcast");

            links.forEach((link) => {
                link.setAttribute("href", latest.url);
                link.classList.remove("is-loading");
                link.removeAttribute("aria-disabled");
                if (link.id !== "heroDownloadBtn") {
                    link.textContent = `Télécharger v${latest.shortVersion}`;
                }
            });

            if (heroLabel) {
                heroLabel.textContent = `Télécharger pour macOS (v${latest.shortVersion})`;
            }

            if (metaEl) {
                const parts = [`Version ${latest.shortVersion}`, `macOS ${latest.minOS}+`];
                if (latest.length > 0) {
                    const mb = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(latest.length / (1024 * 1024));
                    parts.push(`${mb} Mo`);
                }
                const parsedDate = latest.pubDate ? new Date(latest.pubDate) : null;
                if (parsedDate && !Number.isNaN(parsedDate.valueOf())) {
                    parts.push(new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(parsedDate));
                }
                parts.push("Signée & notarisée Apple");
                metaEl.textContent = parts.join(" • ");
            }
        } catch {
            links.forEach((link) => {
                link.classList.remove("is-loading");
                link.removeAttribute("aria-disabled");
            });
            if (heroLabel) heroLabel.textContent = "Consulter le flux de versions";
            if (metaEl) metaEl.textContent = "macOS 14.0+ requis • Voir appcast.xml pour les téléchargements.";
        }
    };

    const formatMMSS = (seconds) => {
        const clamped = Math.max(0, Math.floor(seconds));
        const m = String(Math.floor(clamped / 60)).padStart(2, "0");
        const s = String(clamped % 60).padStart(2, "0");
        return `${m}:${s}`;
    };

    const initStagePreview = () => {
        const deckEl = document.getElementById("previewDeck");
        const tilesEl = document.getElementById("previewTiles");
        const statusEl = document.getElementById("deckStatus");
        const titleEl = document.getElementById("deckTitle");
        const elapsedEl = document.getElementById("deckElapsed");
        const remainingEl = document.getElementById("deckRemaining");
        const progressEl = document.getElementById("deckProgress");
        const queueTitleEl = document.getElementById("queueNextTitle");
        const queueDurationEl = document.getElementById("queueNextDuration");
        if (!deckEl || !tilesEl) return;

        const tracks = [
            { id: "fanfare", title: "Entrée joueurs — Fanfare", duration: 54 },
            { id: "chase", title: "Course-poursuite", duration: 72 },
            { id: "polar", title: "Ambiance Polar — Pluie", duration: 95 },
            { id: "patinoire", title: "Jingle Patinoire", duration: 18 },
            { id: "tension", title: "Tension dramatique", duration: 64 },
            { id: "applause", title: "Applaudissements final", duration: 28 },
        ];

        const state = {
            currentIndex: 0,
            queueIndex: 1,
            elapsed: 18,
            isPlaying: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
            isFading: false,
            fadeTimer: null,
            played: new Set(["patinoire"]),
        };

        const renderTiles = () => {
            tilesEl.replaceChildren();
            tracks.forEach((track, index) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "sound-tile";
                btn.setAttribute("role", "listitem");
                if (index === state.currentIndex) btn.classList.add("is-active");
                if (state.played.has(track.id)) btn.classList.add("is-played");

                const left = document.createElement("span");
                left.style.minWidth = "0";
                const name = document.createElement("span");
                name.className = "sound-tile-name";
                name.textContent = track.title;
                const meta = document.createElement("span");
                meta.className = "sound-tile-meta";
                meta.textContent = formatMMSS(track.duration);
                if (state.played.has(track.id)) {
                    const check = document.createElement("span");
                    check.className = "tile-check";
                    check.textContent = "✓";
                    meta.appendChild(check);
                }
                left.append(name, meta);
                btn.appendChild(left);

                if (index === state.currentIndex) {
                    const badge = document.createElement("span");
                    badge.className = "tile-badge";
                    badge.textContent = "1";
                    btn.appendChild(badge);
                } else if (index === state.queueIndex) {
                    const badge = document.createElement("span");
                    badge.className = "tile-badge";
                    badge.textContent = "FILE";
                    btn.appendChild(badge);
                }

                btn.addEventListener("click", () => {
                    if (index === state.currentIndex) {
                        togglePlayback();
                        return;
                    }
                    if (!state.isPlaying && !state.isFading) {
                        state.played.add(tracks[state.currentIndex].id);
                        state.currentIndex = index;
                        state.queueIndex = (index + 1) % tracks.length;
                        state.elapsed = 0;
                        state.isPlaying = true;
                    } else {
                        state.queueIndex = index;
                    }
                    render();
                });
                tilesEl.appendChild(btn);
            });
        };

        const render = () => {
            const current = tracks[state.currentIndex];
            const queued = tracks[state.queueIndex];
            deckEl.classList.toggle("is-playing", state.isPlaying);
            deckEl.classList.toggle("is-fading", state.isFading);
            deckEl.classList.toggle("is-paused", !state.isPlaying && !state.isFading);

            statusEl.textContent = state.isFading ? "FADE OUT…" : (state.isPlaying ? "EN LECTURE" : `EN PAUSE À ${formatMMSS(state.elapsed)}`);
            titleEl.textContent = current.title;
            elapsedEl.textContent = formatMMSS(state.elapsed);
            remainingEl.textContent = `-${formatMMSS(Math.max(0, current.duration - state.elapsed))}`;
            progressEl.style.width = `${Math.min(100, (state.elapsed / current.duration) * 100)}%`;

            queueTitleEl.textContent = `1. ${queued.title}`;
            queueDurationEl.textContent = formatMMSS(queued.duration);
            renderTiles();
        };

        const advanceToQueue = (forcePlay) => {
            clearTimeout(state.fadeTimer);
            state.isFading = false;
            state.played.add(tracks[state.currentIndex].id);
            state.currentIndex = state.queueIndex;
            state.queueIndex = (state.queueIndex + 1) % tracks.length;
            state.elapsed = 0;
            state.isPlaying = forcePlay ? true : state.isPlaying;
            render();
        };

        const togglePlayback = () => {
            if (state.isFading) {
                clearTimeout(state.fadeTimer);
                state.isFading = false;
                state.isPlaying = true;
                render();
                return;
            }
            if (!state.isPlaying) {
                state.isPlaying = true;
                render();
                return;
            }
            state.isFading = true;
            state.isPlaying = false;
            render();
            state.fadeTimer = setTimeout(() => {
                state.isFading = false;
                render();
            }, 650);
        };

        document.querySelector(".stage-preview")?.addEventListener("click", (event) => {
            const actionEl = event.target.closest("[data-action]");
            if (!actionEl) return;
            const action = actionEl.getAttribute("data-action");
            if (action === "toggle") togglePlayback();
            if (action === "reset") {
                state.elapsed = 0;
                render();
            }
            if (action === "next") advanceToQueue(false);
            if (action === "next-play") advanceToQueue(true);
            if (action === "panic") {
                clearTimeout(state.fadeTimer);
                state.isFading = false;
                state.isPlaying = false;
                render();
            }
        });

        setInterval(() => {
            if (!state.isPlaying) return;
            const current = tracks[state.currentIndex];
            state.elapsed += 1;
            if (state.elapsed >= current.duration) {
                advanceToQueue(true);
            } else {
                render();
            }
        }, 1000);

        render();
    };

    loadLatestRelease();
    initStagePreview();
})();

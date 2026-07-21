/* ============================================================
   IBONARIUM — Cosmos Intelligence Hub
   Standalone JS for GitHub Pages deployment
   No build step required. All API calls go directly to public
   endpoints (NOAA SWPC, NASA Open APIs, Launch Library 2).
   Falls back to realistic mock data on failure.
   ============================================================ */

(function () {
  "use strict";

  // ====== Config ======
  const NASA_KEY = window.IBONARIUM_NASA_KEY || "DEMO_KEY";
  const REFRESH_MS = 60_000;

  // ====== DOM refs ======
  const $ = (id) => document.getElementById(id);
  const elUtcTime = $("utcTime");
  const elUtcDate = $("utcDate");
  const elSolarMetrics = $("solarMetrics");
  const elSolarSkeleton = $("solarSkeleton");
  const elSolarSource = $("solarSource");
  const elSolarUpdated = $("solarUpdated");
  const elDonkiList = $("donkiList");
  const elNeoList = $("neoList");
  const elApodCard = $("apodCard");
  const elLaunchList = $("launchList");
  const elSolarEventsCount = $("solarEventsCount");
  const elNeoCount = $("neoCount");
  const elLaunchCount = $("launchCount");
  const elStatMetrics = $("statMetrics");
  const elStatEvents = $("statEvents");
  const elStatNeo = $("statNeo");
  const elStatLaunches = $("statLaunches");
  const elStatApp = $("statApp");
  const elStatYear = $("statYear");
  const elHudStream = $("hudStream");
  const elHudUpdated = $("hudUpdated");
  const elHudViz = $("hudViz");
  const elHudSrc = $("hudSrc");
  const elEyesFrame = $("eyesFrame");
  const elEyesLoading = $("eyesLoading");
  const elEyesAppLabel = $("eyesAppLabel");

  elStatYear.textContent = new Date().getUTCFullYear();

  // ====== UTC clock ======
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  function updateClock() {
    const d = new Date();
    const time = d.toISOString().slice(11, 19);
    const date = `${d.getUTCDate().toString().padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    if (elUtcTime) elUtcTime.textContent = time;
    if (elUtcDate) elUtcDate.textContent = date;
  }
  setInterval(updateClock, 1000);
  updateClock();

  // ====== Utility ======
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function relTime(iso) {
    if (!iso) return "—";
    const diff = Date.now() - new Date(iso).getTime();
    if (diff < 0) return "in future";
    const min = Math.floor(diff / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.floor(hr / 24)}d ago`;
  }

  function shortDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${d.getUTCDate().toString().padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  function shortTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${d.getUTCHours().toString().padStart(2, "0")}:${d.getUTCMinutes().toString().padStart(2, "0")} UTC`;
  }

  function lunarDistance(km) {
    const ld = km / 384400;
    if (ld < 1) return `${ld.toFixed(2)} LD`;
    if (ld < 10) return `${ld.toFixed(1)} LD`;
    return `${ld.toFixed(0)} LD`;
  }

  async function fetchJson(url, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  // ====== Sparkline (SVG) ======
  function sparkline(data, color = "#ffd60a", w = 56, h = 18) {
    if (!data || data.length < 2) return "";
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const stepX = w / (data.length - 1);
    const points = data.map((v, i) => {
      const x = i * stepX;
      const y = h - 4 - ((v - min) / range) * (h - 8);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    const path = "M " + points.join(" L ");
    const areaPath = `${path} L ${w} ${h} L 0 ${h} Z`;
    const gradId = `sg-${color.replace("#", "")}-${Math.round(Math.random() * 1e6)}`;
    return `<svg class="sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.35" />
        <stop offset="100%" stop-color="${color}" stop-opacity="0" />
      </linearGradient></defs>
      <path d="${areaPath}" fill="url(#${gradId})" />
      <path d="${path}" stroke="${color}" stroke-width="1.25" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${(data.length - 1) * stepX}" cy="${h - 4 - ((data[data.length - 1] - min) / range) * (h - 8)}" r="1.5" fill="${color}" />
    </svg>`;
  }

  // ====== Status mappers ======
  function kpLevel(kp) {
    if (kp >= 7) return { label: "Severe", color: "red" };
    if (kp >= 6) return { label: "Moderate", color: "orange" };
    if (kp >= 5) return { label: "Minor", color: "yellow" };
    if (kp >= 4) return { label: "Unsettled", color: "yellow" };
    return { label: "Quiet", color: "green" };
  }
  function windLevel(v) {
    if (v >= 700) return { label: "Fast", color: "orange" };
    if (v >= 550) return { label: "Moderate", color: "yellow" };
    return { label: "Slow", color: "green" };
  }
  function bzLevel(bz) {
    if (bz <= -10) return { label: "Strong S", color: "red" };
    if (bz <= -5) return { label: "South", color: "orange" };
    if (bz < 0) return { label: "Weak S", color: "yellow" };
    return { label: "North", color: "green" };
  }
  function xrayLevel(cls) {
    if (cls.startsWith("X")) return { label: "Severe", color: "red" };
    if (cls.startsWith("M")) return { label: "Strong", color: "orange" };
    if (cls.startsWith("C")) return { label: "Moderate", color: "yellow" };
    return { label: "Quiet", color: "green" };
  }

  const LEVEL_COLOR = {
    green: "#00ff9d",
    yellow: "#ffd60a",
    orange: "#ff9e00",
    red: "#ff3d5a",
    cyan: "#00b4d8",
    mute: "#7a8094",
  };

  // ====== No-data placeholder (used only when a specific NOAA endpoint is unreachable) ======
  function noData(id, label, note) {
    return {
      id, label, value: "—", status: "NO DATA", level: "mute", note: note || "Source unreachable",
    };
  }

  function emptyMetrics() {
    // Skeleton shown before the first successful fetch — every value is "—"
    return [
      noData("kp", "KP INDEX", "3-hour geomagnetic index"),
      noData("wind", "SOLAR WIND", "ACE / DSCOVR L1"),
      noData("bz", "IMF Bz", "Magnetic field Z-component"),
      noData("density", "PLASMA DENSITY", "Proton density at L1"),
      noData("bt", "IMF |B|", "Total field strength"),
      noData("xray", "X-RAY FLUX", "GOES 1–8 Å"),
      noData("xray_bg", "X-RAY BACKGROUND", "GOES 24h background"),
      noData("f107", "F10.7 FLUX", "Penticton 10.7cm radio flux"),
      noData("proton", "PROTON FLUX", "GOES >10 MeV"),
      noData("electron", "ELECTRON FLUX", "GOES >2 MeV"),
      noData("ar", "ACTIVE REGIONS", "NOAA AR count"),
      noData("sunspots", "SUNSPOTS", "Total visible spot count"),
      noData("flares", "FLARES (24H)", "M+ class past 24h"),
      noData("r_scale", "R-SCALE", "Radio blackout scale"),
      noData("s_scale", "S-SCALE", "Solar radiation scale"),
      noData("g_scale", "G-SCALE", "Geomagnetic storm scale"),
      noData("aurora", "AURORA FORECAST", "OVATION model 30-min"),
      noData("dst", "DST INDEX", "Kyoto disturbance storm-time"),
    ];
  }

  // ====== Mock data for EVENTS panel only (DONKI / APOD / NeoWS / Launches fallback) ======
  function mockDonki() {
    const now = Date.now();
    const titles = [
      "M1.2 solar flare at AR3576",
      "CME detected by LASCO C2",
      "Coronal hole CH73 — high speed stream expected",
      "Solar wind speed enhancement at L1",
      "Active region 3590 magnetic complexity",
      "C3.4 flare with associated EUV wave",
    ];
    const details = [
      "Peak flux 1.2e-5 W/m², location N15E42",
      "Halo CME with linear speed 612 km/s",
      "Recurrent coronal hole producing 600+ km/s wind",
      "Bz turned southward to -7nT",
      "Beta-Gamma-Delta configuration, M-class flares likely",
      "EUV wave observed propagating across disk",
    ];
    const types = ["flare", "cme", "coronal_hole", "notification", "solar_region", "flare"];
    return titles.map((t, i) => ({
      id: `mock-donki-${i}`,
      type: types[i],
      startTime: new Date(now - i * 6 * 3600000).toISOString(),
      title: t,
      detail: details[i],
    }));
  }

  function mockApod() {
    return {
      date: new Date().toISOString().slice(0, 10),
      title: "Webb Captures Pillars of Creation",
      explanation: "Webb's near-infrared view reveals newly formed stars sculpting the iconic Pillars.",
      url: "https://apod.nasa.gov/apod/image/2401/CygnusWall_Lewis_960.jpg",
      mediaType: "image",
      copyright: "NASA APOD Archive",
    };
  }

  function mockNeos() {
    const now = Date.now();
    const seed = Math.floor(now / 86400000);
    let s = seed + 9000;
    const r = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const names = ["(2024 ON)", "(2024 PB1)", "(2023 RX12)", "(2024 QD2)", "(2024 SF3)", "(2024 RO11)", "(2024 SR2)", "(2024 QJ3)"];
    return names.map((name, i) => {
      const distLu = 1 + r() * 18;
      const diameter = 8 + r() * 220;
      const velocity = 8 + r() * 22;
      const hazardous = diameter > 140 && distLu < 8;
      return {
        name,
        designation: name.replace(/[()]/g, ""),
        distanceKm: distLu * 384400,
        distanceLu: distLu,
        approach: new Date(now + i * 86400000 + r() * 86400000).toISOString(),
        diameter,
        velocity,
        hazardous,
      };
    }).sort((a, b) => +new Date(a.approach) - +new Date(b.approach));
  }

  function mockLaunches() {
    const now = Date.now();
    return [
      { id: "l1", name: "Starlink Group 8-12", provider: "SpaceX", vehicle: "Falcon 9 Block 5", pad: "KSC LC-39A", net: new Date(now + 2 * 86400000 + 5 * 3600000).toISOString(), status: "Go" },
      { id: "l2", name: "Progress MS-29 Cargo", provider: "Roscosmos", vehicle: "Soyuz-2.1a", pad: "Baikonur Site 31", net: new Date(now + 4 * 86400000 + 11 * 3600000).toISOString(), status: "Go" },
      { id: "l3", name: "OneWeb 21", provider: "ISRO", vehicle: "LVM-3", pad: "SDSC SHAR", net: new Date(now + 7 * 86400000 + 3 * 3600000).toISOString(), status: "TBD" },
      { id: "l4", name: "Polaris Dawn Crewed", provider: "SpaceX", vehicle: "Falcon 9 / Crew Dragon", pad: "KSC LC-39A", net: new Date(now + 10 * 86400000 + 7 * 3600000).toISOString(), status: "Go" },
    ];
  }

  // ====== Live data fetchers ======
  function isoDaysAgo(n) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  }
  function isoDaysAhead(n) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  async function fetchSpaceWeather() {
    // === Parallel fetch of ALL NOAA SWPC real-time products ===
    // Every metric comes from a different NOAA endpoint. Each one is independent:
    // if one fails, the rest still display their real values.
    const [
      kpData, magData, windData, xrayData, xrayBgData, xrayFlaresData,
      protonData, electronData, solarRegionsData, f107Data, dstData,
      scalesData, auroraData,
    ] = await Promise.all([
      // 1. Kp Index (3-hour geomagnetic)
      fetchJson("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"),
      // 2. Real-time solar wind magnetic field (Bz, Bt) — per-minute from ACE/DSCOVR
      fetchJson("https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json"),
      // 3. Real-time solar wind plasma (speed, density, temp) — per-minute
      fetchJson("https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json"),
      // 4. GOES X-ray flux (1–8 Å, 6-hour history)
      fetchJson("https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json"),
      // 5. GOES X-ray background (24h mean)
      fetchJson("https://services.swpc.noaa.gov/json/goes/primary/xray-background-7-day.json"),
      // 6. GOES latest X-ray flare (current event class)
      fetchJson("https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json"),
      // 7. GOES integral protons (>10 MeV, 1-day history)
      fetchJson("https://services.swpc.noaa.gov/json/goes/primary/integral-protons-1-day.json"),
      // 8. GOES integral electrons (>2 MeV, 1-day history)
      fetchJson("https://services.swpc.noaa.gov/json/goes/primary/integral-electrons-1-day.json"),
      // 9. Active regions + sunspot count (NOAA daily solar region summary)
      fetchJson("https://services.swpc.noaa.gov/json/solar_regions.json"),
      // 10. F10.7 cm solar radio flux (Penticton, 30-day)
      fetchJson("https://services.swpc.noaa.gov/products/10cm-flux-30-day.json"),
      // 11. Kyoto DST index (hourly)
      fetchJson("https://services.swpc.noaa.gov/products/kyoto-dst.json"),
      // 12. NOAA R/S/G scales (radio/solar/geomagnetic storm levels)
      fetchJson("https://services.swpc.noaa.gov/products/noaa-scales.json"),
      // 13. OVATION aurora model (latest 30-min forecast)
      fetchJson("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json"),
    ]);

    // Start from empty "—" placeholders, then overwrite each one we successfully fetched.
    const metrics = emptyMetrics();
    const byId = Object.fromEntries(metrics.map((m) => [m.id, m]));
    let fetchedCount = 0;

    // --- Kp ---
    if (Array.isArray(kpData) && kpData.length > 0) {
      // Format: [{time_tag, Kp, a_running, station_count}, ...]
      const rows = kpData;
      const last = rows[rows.length - 1];
      if (last && typeof last.Kp === "number") {
        const v = last.Kp;
        Object.assign(byId.kp, {
          value: `Kp ${v.toFixed(1)}`,
          status: kpLevel(v).label,
          level: kpLevel(v).color,
          series: rows.slice(-24).map((r) => Number(r.Kp)).filter((x) => !Number.isNaN(x)),
          note: `Updated ${last.time_tag ? last.time_tag.slice(11, 16) : ""} UTC`,
        });
        fetchedCount++;
      }
    }

    // --- Solar wind magnetic field: Bz + |B| ---
    if (Array.isArray(magData) && magData.length > 0) {
      // Latest sample with valid Bz_gsm
      const valid = magData.filter((d) => d && typeof d.bz_gsm === "number");
      const last = valid[valid.length - 1];
      if (last) {
        const bz = last.bz_gsm;
        const bt = last.bt;
        Object.assign(byId.bz, {
          value: bz.toFixed(1),
          unit: "nT",
          status: bzLevel(bz).label,
          level: bzLevel(bz).color,
          series: valid.slice(-24).map((d) => d.bz_gsm),
          note: "ACE / DSCOVR L1 real-time",
        });
        if (byId.bt) {
          Object.assign(byId.bt, {
            value: bt.toFixed(1),
            unit: "nT",
            status: bt > 15 ? "Strong" : bt > 8 ? "Moderate" : "Weak",
            level: bt > 15 ? "orange" : bt > 8 ? "yellow" : "green",
            series: valid.slice(-24).map((d) => d.bt),
            note: "Total IMF magnitude",
          });
        }
        fetchedCount++;
      }
    }

    // --- Solar wind plasma: speed + density (RTSW keys are proton_speed, proton_density) ---
    if (Array.isArray(windData) && windData.length > 0) {
      const valid = windData.filter((d) => d && typeof d.proton_speed === "number" && d.proton_speed > 0);
      const last = valid[valid.length - 1];
      if (last) {
        const speed = last.proton_speed;
        const density = last.proton_density;
        Object.assign(byId.wind, {
          value: speed.toFixed(0),
          unit: "km/s",
          status: windLevel(speed).label,
          level: windLevel(speed).color,
          series: valid.slice(-24).map((d) => d.proton_speed),
          note: "ACE / DSCOVR L1 real-time",
        });
        if (byId.density && typeof density === "number") {
          Object.assign(byId.density, {
            value: density.toFixed(1),
            unit: "p/cm³",
            status: density > 15 ? "Elevated" : "Normal",
            level: density > 15 ? "yellow" : "green",
            series: valid.slice(-24).map((d) => d.proton_density),
            note: "Proton density at L1",
          });
        }
        fetchedCount++;
      }
    }

    // --- GOES X-ray flux (latest short-channel reading) ---
    if (Array.isArray(xrayData) && xrayData.length > 0) {
      // short channel = "0.05-0.4nm" (NOAA uses 0.1-0.8 nm too — we filter for the long channel)
      const longChan = xrayData.filter((d) => d && d.energy === "0.1-0.8nm" && typeof d.flux === "number" && d.flux > 0);
      const last = longChan[longChan.length - 1];
      if (last) {
        const f = last.flux;
        let cls = "A", val = 0;
        if (f >= 1e-4) { cls = "X"; val = f / 1e-4; }
        else if (f >= 1e-5) { cls = "M"; val = f / 1e-5; }
        else if (f >= 1e-6) { cls = "C"; val = f / 1e-6; }
        else if (f >= 1e-7) { cls = "B"; val = f / 1e-7; }
        else { cls = "A"; val = f / 1e-8; }
        Object.assign(byId.xray, {
          value: `${cls}${val.toFixed(1)}`,
          unit: "W/m²",
          status: xrayLevel(cls).label,
          level: xrayLevel(cls).color,
          series: longChan.slice(-24).map((d) => Math.log10((d.flux || 1e-9)) + 8),
          note: "GOES 1–8 Å real-time",
        });
        fetchedCount++;
      }
    }

    // --- GOES X-ray background (latest 24h mean) ---
    if (Array.isArray(xrayBgData) && xrayBgData.length > 0) {
      const last = xrayBgData[xrayBgData.length - 1];
      if (last && typeof last.background === "number") {
        const f = last.background;
        let cls = "A", val = 0;
        if (f >= 1e-4) { cls = "X"; val = f / 1e-4; }
        else if (f >= 1e-5) { cls = "M"; val = f / 1e-5; }
        else if (f >= 1e-6) { cls = "C"; val = f / 1e-6; }
        else if (f >= 1e-7) { cls = "B"; val = f / 1e-7; }
        else { cls = "A"; val = f / 1e-8; }
        Object.assign(byId.xray_bg, {
          value: `${cls}${val.toFixed(1)}`,
          status: xrayLevel(cls).label,
          level: xrayLevel(cls).color,
          series: xrayBgData.slice(-14).map((d) => Math.log10((d.background || 1e-9)) + 8),
          note: "GOES 24h mean",
        });
        fetchedCount++;
      }
    }

    // --- GOES latest flare event ---
    if (Array.isArray(xrayFlaresData) && xrayFlaresData.length > 0) {
      const flare = xrayFlaresData[xrayFlaresData.length - 1];
      if (flare && flare.max_class) {
        const cls = flare.max_class;
        // Count M+ flares in past 24h using the full history (we only have latest here, so use current class)
        const flareClassLetter = cls[0];
        const sev = flareClassLetter === "X" ? "Severe" : flareClassLetter === "M" ? "Strong" : flareClassLetter === "C" ? "Moderate" : "Quiet";
        const lvl = flareClassLetter === "X" ? "red" : flareClassLetter === "M" ? "orange" : flareClassLetter === "C" ? "yellow" : "green";
        Object.assign(byId.flares, {
          value: cls,
          status: sev,
          level: lvl,
          note: `Latest: ${flare.begin_class} → ${flare.max_class}`,
        });
        fetchedCount++;
      }
    }

    // --- GOES integral protons (>10 MeV) ---
    if (Array.isArray(protonData) && protonData.length > 0) {
      const p10 = protonData.filter((d) => d && d.energy === ">=10 MeV" && typeof d.flux === "number");
      const last = p10[p10.length - 1];
      if (last) {
        const p = last.flux;
        Object.assign(byId.proton, {
          value: p.toFixed(2),
          unit: "pfu",
          status: p > 10 ? "Elevated" : p > 1 ? "Low" : "Quiet",
          level: p > 100 ? "red" : p > 10 ? "orange" : p > 1 ? "yellow" : "cyan",
          series: p10.slice(-24).map((d) => d.flux),
          note: "GOES >10 MeV integral",
        });
        fetchedCount++;
      }
    }

    // --- GOES integral electrons (>2 MeV) ---
    if (Array.isArray(electronData) && electronData.length > 0) {
      const e2 = electronData.filter((d) => d && d.energy === ">=2 MeV" && typeof d.flux === "number");
      const last = e2[e2.length - 1];
      if (last) {
        const e = last.flux;
        Object.assign(byId.electron, {
          value: e.toFixed(0),
          unit: "pfu",
          status: e > 1000 ? "High" : e > 100 ? "Moderate" : "Low",
          level: e > 1000 ? "orange" : e > 100 ? "yellow" : "cyan",
          series: e2.slice(-24).map((d) => d.flux),
          note: "GOES >2 MeV integral",
        });
        fetchedCount++;
      }
    }

    // --- Active regions + total sunspot count (filter by latest observed_date) ---
    if (Array.isArray(solarRegionsData) && solarRegionsData.length > 0) {
      // Find the latest observed_date — solar_regions.json contains multi-day history
      const latestDate = solarRegionsData
        .map((r) => r.observed_date)
        .filter(Boolean)
        .sort()
        .reverse()[0];
      const todayRegions = latestDate
        ? solarRegionsData.filter((r) => r.observed_date === latestDate)
        : solarRegionsData;
      const arCount = todayRegions.length;
      const totalSpots = todayRegions.reduce((sum, r) => sum + (r.number_spots || 0), 0);
      const todayMFlares = todayRegions.reduce((sum, r) => sum + (r.m_xray_events || 0), 0);
      const todayXFlares = todayRegions.reduce((sum, r) => sum + (r.x_xray_events || 0), 0);
      Object.assign(byId.ar, {
        value: arCount.toString(),
        status: arCount > 10 ? "High" : arCount > 5 ? "Moderate" : "Low",
        level: arCount > 10 ? "orange" : arCount > 5 ? "yellow" : "green",
        note: `NOAA AR · ${latestDate || "today"}`,
      });
      Object.assign(byId.sunspots, {
        value: totalSpots.toString(),
        status: totalSpots > 100 ? "Active" : totalSpots > 50 ? "Moderate" : "Quiet",
        level: totalSpots > 100 ? "orange" : totalSpots > 50 ? "yellow" : "green",
        note: `Total spots across ${arCount} regions`,
      });
      // Update the "FLARES (24H)" metric with the actual M+X count from solar regions
      if (todayMFlares > 0 || todayXFlares > 0) {
        const totalMX = todayMFlares + todayXFlares;
        Object.assign(byId.flares, {
          value: `${todayXFlares}X / ${todayMFlares}M`,
          status: todayXFlares > 0 ? "Severe" : todayMFlares > 3 ? "Strong" : "Active",
          level: todayXFlares > 0 ? "red" : todayMFlares > 3 ? "orange" : "yellow",
          note: `M+X class today (24h)`,
        });
      }
      fetchedCount++;
    }

    // --- F10.7 cm solar radio flux (Penticton, 30-day) ---
    if (Array.isArray(f107Data) && f107Data.length > 0) {
      // Format: [{time_tag, flux}, ...]
      const last = f107Data[f107Data.length - 1];
      if (last && typeof last.flux === "number") {
        const v = last.flux;
        Object.assign(byId.f107, {
          value: v.toFixed(0),
          unit: "sfu",
          status: v > 180 ? "High" : v > 120 ? "Active" : v > 80 ? "Normal" : "Low",
          level: v > 180 ? "yellow" : v > 120 ? "green" : v > 80 ? "green" : "cyan",
          series: f107Data.slice(-14).map((d) => Number(d.flux)).filter((x) => !Number.isNaN(x)),
          note: `Penticton · ${last.time_tag ? last.time_tag.slice(0, 10) : "latest"}`,
        });
        fetchedCount++;
      }
    }

    // --- Kyoto DST index ---
    if (Array.isArray(dstData) && dstData.length > 0) {
      const last = dstData[dstData.length - 1];
      if (last && typeof last.dst === "number") {
        const dst = last.dst;
        Object.assign(byId.dst, {
          value: dst.toFixed(0),
          unit: "nT",
          status: dst < -100 ? "Storm" : dst < -50 ? "Active" : dst < -20 ? "Unsettled" : "Quiet",
          level: dst < -100 ? "red" : dst < -50 ? "orange" : dst < -20 ? "yellow" : "green",
          series: dstData.slice(-24).map((d) => d.dst),
          note: "Kyoto disturbance storm-time",
        });
        fetchedCount++;
      }
    }

    // --- NOAA R/S/G scales ---
    if (scalesData && typeof scalesData === "object") {
      const day0 = scalesData["0"];
      if (day0) {
        const rScale = day0.R ? (day0.R.Scale === "0" || !day0.R.Scale ? 0 : parseInt(day0.R.Scale, 10)) : 0;
        const sScale = day0.S ? (day0.S.Scale === "0" || !day0.S.Scale ? 0 : parseInt(day0.S.Scale, 10)) : 0;
        const gScale = day0.G ? (day0.G.Scale === "0" || !day0.G.Scale ? 0 : parseInt(day0.G.Scale, 10)) : 0;
        const scaleLabel = (n) => n === 0 ? "None" : `Level ${n}`;
        const scaleColor = (n) => n >= 4 ? "red" : n >= 3 ? "orange" : n >= 2 ? "yellow" : n === 1 ? "yellow" : "green";
        const scaleStatus = (n, type) => n === 0 ? "Quiet" : `${type} ${n}`;
        Object.assign(byId.r_scale, {
          value: scaleLabel(rScale),
          status: scaleStatus(rScale, "R"),
          level: scaleColor(rScale),
          note: `Radio blackout (R1–R5) · ${day0.R && day0.R.MinorProb ? day0.R.MinorProb + "% minor" : "—"}`,
        });
        Object.assign(byId.s_scale, {
          value: scaleLabel(sScale),
          status: scaleStatus(sScale, "S"),
          level: scaleColor(sScale),
          note: `Solar radiation (S1–S5) · ${day0.S && day0.S.Prob ? day0.S.Prob + "% prob" : "—"}`,
        });
        Object.assign(byId.g_scale, {
          value: scaleLabel(gScale),
          status: scaleStatus(gScale, "G"),
          level: scaleColor(gScale),
          note: `Geomagnetic storm (G1–G5)`,
        });
        fetchedCount++;
      }
    }

    // --- Aurora forecast (OVATION model) ---
    if (auroraData && auroraData["Forecast Time"]) {
      // Compute the max aurora probability in the latest forecast
      const coords = auroraData.coordinates || [];
      let maxProb = 0;
      // Sample 1 in 50 to keep it fast
      for (let i = 0; i < coords.length; i += 50) {
        const prob = coords[i][2];
        if (prob > maxProb) maxProb = prob;
      }
      const auroraLevel = maxProb > 80 ? "High" : maxProb > 50 ? "Moderate" : maxProb > 20 ? "Low" : "Quiet";
      const auroraColor = maxProb > 80 ? "green" : maxProb > 50 ? "yellow" : maxProb > 20 ? "yellow" : "mute";
      Object.assign(byId.aurora, {
        value: auroraLevel,
        status: `${maxProb.toFixed(0)}% max`,
        level: auroraColor,
        note: `OVATION 30-min forecast`,
      });
      fetchedCount++;
    }

    // Order metrics in the standard display order
    const order = ["kp", "wind", "bz", "bt", "density", "xray", "xray_bg", "f107", "proton", "electron", "ar", "sunspots", "flares", "r_scale", "s_scale", "g_scale", "aurora", "dst"];
    metrics.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

    const source = fetchedCount === 0
      ? "NOAA SWPC UNREACHABLE"
      : `NOAA SWPC · ${metrics.filter((m) => m.value !== "—").length}/${metrics.length} LIVE`;

    return { metrics, source, updated: new Date().toISOString() };
  }

  async function fetchDonki() {
    const start = isoDaysAgo(7);
    const data = await fetchJson(`https://api.nasa.gov/DONKI/notifications?startDate=${start}&api_key=${NASA_KEY}`);
    if (!Array.isArray(data)) return mockDonki();
    return data.slice(0, 12).map((d, i) => {
      const msg = d.messageBody || "";
      const msgType = d.messageType || "notification";
      let type = "notification";
      if (/flare/i.test(msgType)) type = "flare";
      else if (/cme/i.test(msgType)) type = "cme";
      else if (/coronal/i.test(msgType)) type = "coronal_hole";
      else if (/solar.region/i.test(msgType)) type = "solar_region";
      return {
        id: d.messageID || `donki-${i}`,
        type,
        startTime: d.messageIssueTime || new Date().toISOString(),
        title: msgType,
        detail: msg.slice(0, 240).replace(/\s+/g, " ").trim(),
        link: d.messageURL,
      };
    });
  }

  async function fetchApod() {
    const d = await fetchJson(`https://api.nasa.gov/planetary/apod?api_key=${NASA_KEY}`);
    if (!d) return mockApod();
    return {
      date: d.date || new Date().toISOString().slice(0, 10),
      title: d.title || "APOD",
      explanation: (d.explanation || "").slice(0, 280),
      url: d.url || "",
      hdurl: d.hdurl,
      mediaType: d.media_type === "video" ? "video" : "image",
      copyright: d.copyright,
    };
  }

  async function fetchNeo() {
    const start = isoDaysAgo(0);
    const end = isoDaysAhead(7);
    const d = await fetchJson(`https://api.nasa.gov/neo/rest/v1/feed?start_date=${start}&end_date=${end}&api_key=${NASA_KEY}`);
    if (!d || !d.near_earth_objects) return mockNeos();
    const out = [];
    for (const date of Object.keys(d.near_earth_objects)) {
      for (const neo of d.near_earth_objects[date]) {
        const approaches = neo.close_approach_data;
        if (!approaches || approaches.length === 0) continue;
        const a = approaches[0];
        const miss = a.miss_distance || {};
        const relVel = a.relative_velocity || {};
        const estDiam = (neo.estimated_diameter && neo.estimated_diameter.kilometers) || {};
        out.push({
          name: neo.name || "—",
          designation: neo.designation || neo.name || "—",
          distanceKm: parseFloat(miss.kilometers || "0"),
          distanceLu: parseFloat(miss.lunar || "0"),
          approach: a.close_approach_date_full || a.close_approach_date || date,
          diameter: (estDiam.estimated_diameter_max || 0) * 1000,
          velocity: parseFloat(relVel.kilometers_per_second || "0"),
          hazardous: Boolean(neo.is_potentially_hazardous_asteroid),
        });
      }
    }
    out.sort((a, b) => +new Date(a.approach) - +new Date(b.approach));
    return out.slice(0, 8);
  }

  async function fetchLaunches() {
    const d = await fetchJson("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=8&mode=detailed", 10000);
    if (!d || !Array.isArray(d.results)) return mockLaunches();
    return d.results.slice(0, 8).map((l, i) => ({
      id: l.id || `launch-${i}`,
      name: l.name || "—",
      provider: (l.launch_service_provider && l.launch_service_provider.name) || "—",
      vehicle: (l.rocket && l.rocket.rocket && l.rocket.rocket.configuration && l.rocket.rocket.configuration.full_name) || "—",
      pad: (l.pad && l.pad.name) || "—",
      net: l.net || new Date().toISOString(),
      status: (l.status && l.status.name) || "TBD",
    }));
  }

  // ====== Renderers ======
  function renderMetric(m) {
    const color = LEVEL_COLOR[m.level] || LEVEL_COLOR.mute;
    return `<div class="metric-row">
      <div class="metric-left">
        <div class="metric-label-row">
          <span class="dot dot-${m.level === "mute" ? "yellow" : m.level}"></span>
          <span class="metric-label">${escapeHtml(m.label)}</span>
        </div>
        <div class="metric-value-row">
          <span class="metric-value" style="color:${color}">${escapeHtml(m.value)}</span>
          ${m.unit ? `<span class="metric-unit">${escapeHtml(m.unit)}</span>` : ""}
        </div>
        ${m.note ? `<div class="metric-note">${escapeHtml(m.note)}</div>` : ""}
      </div>
      <div class="metric-right">
        <span class="metric-status" style="color:${color}">${escapeHtml(m.status)}</span>
        ${m.series ? sparkline(m.series, color) : ""}
      </div>
    </div>`;
  }

  function renderDonkiItem(e) {
    const iconMap = { flare: "🔥", cme: "⚡", coronal_hole: "⊙", solar_region: "◐", mse: "⌬", notification: "⚠" };
    const colorMap = { flare: "orange", cme: "red", coronal_hole: "cyan", solar_region: "cyan", mse: "green", notification: "yellow" };
    const color = colorMap[e.type] || "yellow";
    const icon = iconMap[e.type] || "⚠";
    return `<article class="feed-card">
      <div class="feed-icon" style="color:var(--ib-${color === "yellow" ? "gold" : color})">${icon}</div>
      <div class="feed-body">
        <div class="feed-head-row">
          <span class="meta mute">${shortDate(e.startTime)} · ${shortTime(e.startTime)}</span>
        </div>
        <div class="feed-title">${escapeHtml(e.title)}</div>
        <div class="feed-detail">${escapeHtml(e.detail)}</div>
      </div>
    </article>`;
  }

  function renderNeoItem(n) {
    const hazard = n.hazardous;
    return `<article class="feed-card ${hazard ? "hazard" : ""}">
      <div class="feed-icon" style="color:var(--ib-${hazard ? "red" : "cyan"})">⋆</div>
      <div class="feed-body">
        <div class="feed-head-row">
          <span class="meta mute">${shortDate(n.approach)} · ${shortTime(n.approach)}</span>
          ${hazard ? `<span class="meta red">PHA</span>` : ""}
        </div>
        <div class="feed-title">${escapeHtml(n.name)}</div>
        <div class="feed-stats">
          <div>
            <div class="feed-stat-label">DIST</div>
            <div class="feed-stat-value gold">${lunarDistance(n.distanceKm)}</div>
          </div>
          <div>
            <div class="feed-stat-label">DIAM</div>
            <div class="feed-stat-value white">${n.diameter.toFixed(0)}m</div>
          </div>
          <div>
            <div class="feed-stat-label">VEL</div>
            <div class="feed-stat-value white">${n.velocity.toFixed(1)}km/s</div>
          </div>
        </div>
      </div>
    </article>`;
  }

  function renderApod(a) {
    if (!a) return `<div class="feed-empty">No APOD available</div>`;
    const img = a.mediaType === "image" && a.url
      ? `<img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.title)}" loading="lazy" />`
      : `<div class="feed-icon cyan">⊙</div>`;
    return `<article class="feed-card-apod">
      ${img}
      <div class="feed-body">
        <div class="feed-head-row">
          <span class="meta cyan">NASA APOD · ${shortDate(a.date)}</span>
        </div>
        <div class="feed-title">${escapeHtml(a.title)}</div>
        <div class="feed-detail">${escapeHtml(a.explanation)}</div>
        ${a.copyright ? `<div class="meta mute" style="margin-top:4px">© ${escapeHtml(a.copyright)}</div>` : ""}
      </div>
    </article>`;
  }

  function renderLaunchItem(l) {
    return `<article class="feed-card">
      <div class="feed-icon" style="color:var(--ib-green)">↑</div>
      <div class="feed-body">
        <div class="feed-head-row">
          <span class="meta green">LAUNCH · ${shortDate(l.net)}</span>
          <span class="meta mute">${shortTime(l.net)}</span>
        </div>
        <div class="feed-title">${escapeHtml(l.name)}</div>
        <div class="feed-detail">${escapeHtml(l.vehicle)} · ${escapeHtml(l.provider)} · ${escapeHtml(l.pad)}</div>
      </div>
    </article>`;
  }

  function renderEmpty(msg) {
    return `<div class="feed-empty">${escapeHtml(msg)}</div>`;
  }

  // ====== Main refresh cycle ======
  async function refresh() {
    const [sw, donki, apod, neos, launches] = await Promise.all([
      fetchSpaceWeather(),
      fetchDonki(),
      fetchApod(),
      fetchNeo(),
      fetchLaunches(),
    ]);

    // Solar panel
    if (elSolarSkeleton) elSolarSkeleton.style.display = "none";
    if (elSolarMetrics) elSolarMetrics.innerHTML = sw.metrics.map(renderMetric).join("");
    if (elSolarSource) elSolarSource.textContent = sw.source;
    if (elSolarUpdated) elSolarUpdated.textContent = relTime(sw.updated);

    // Events panel
    if (elDonkiList) elDonkiList.innerHTML = donki.length ? donki.map(renderDonkiItem).join("") : renderEmpty("No active solar events");
    if (elNeoList) elNeoList.innerHTML = neos.length ? neos.map(renderNeoItem).join("") : renderEmpty("No close approaches in window");
    if (elApodCard) elApodCard.innerHTML = renderApod(apod);
    if (elLaunchList) elLaunchList.innerHTML = launches.length ? launches.map(renderLaunchItem).join("") : renderEmpty("No scheduled launches");

    // Counts
    if (elSolarEventsCount) elSolarEventsCount.textContent = String(donki.length);
    if (elNeoCount) elNeoCount.textContent = String(neos.length);
    if (elLaunchCount) elLaunchCount.textContent = String(launches.length);
    if (elStatMetrics) elStatMetrics.textContent = `${sw.metrics.length} METRICS`;
    if (elStatEvents) elStatEvents.textContent = `${donki.length} EVENTS`;
    if (elStatNeo) elStatNeo.textContent = `${neos.length} NEO`;
    if (elStatLaunches) elStatLaunches.textContent = `${launches.length} LAUNCHES`;
    if (elHudStream) elHudStream.textContent = sw.source;
    if (elHudUpdated) elHudUpdated.textContent = `UPDATED ${relTime(sw.updated).toUpperCase()}`;
  }

  // ====== Eyes app switcher ======
  const EYES_APPS = {
    "solar-system": { url: "https://eyes.nasa.gov/apps/solar-system/", label: "EYES ON THE SOLAR SYSTEM", viz: "NASA EYES · SOLAR SYSTEM", src: "NASA / JPL" },
    "earth": { url: "https://eyes.nasa.gov/apps/earth/", label: "EYES ON THE EARTH", viz: "NASA EYES · EARTH", src: "NASA / EOS" },
    "mars": { url: "https://eyes.nasa.gov/apps/mars2020/", label: "EYES ON MARS (PERSEVERANCE)", viz: "NASA EYES · MARS 2020", src: "NASA / JPL · M2020" },
    "asteroids": { url: "https://eyes.nasa.gov/apps/asteroids/", label: "EYES ON ASTEROIDS", viz: "NASA EYES · ASTEROIDS", src: "NASA / JPL · CNEOS" },
    "dsn": { url: "https://eyes.nasa.gov/apps/dsn-now/", label: "DEEP SPACE NETWORK NOW", viz: "NASA EYES · DSN NOW", src: "NASA / JPL · DSN" },
  };

  function switchEyesApp(appId) {
    const app = EYES_APPS[appId];
    if (!app) return;
    if (elEyesFrame) elEyesFrame.src = app.url;
    if (elEyesAppLabel) elEyesAppLabel.textContent = app.label;
    if (elHudViz) elHudViz.textContent = app.viz;
    if (elHudSrc) elHudSrc.textContent = app.src;
    if (elStatApp) elStatApp.textContent = appId.toUpperCase();
    if (elEyesLoading) elEyesLoading.classList.remove("hidden");

    // Update tab + app-btn active state
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.app === appId));
    document.querySelectorAll(".app-btn").forEach((b) => b.classList.toggle("active", b.dataset.app === appId));
  }

  // Hide loading overlay once iframe loads
  if (elEyesFrame) {
    elEyesFrame.addEventListener("load", () => {
      setTimeout(() => {
        if (elEyesLoading) elEyesLoading.classList.add("hidden");
      }, 500);
    });
    // Safety: hide after 8s even if load event doesn't fire (some apps delay it)
    setTimeout(() => {
      if (elEyesLoading) elEyesLoading.classList.add("hidden");
    }, 8000);
  }

  // Bind tab clicks
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const app = btn.dataset.app;
      if (EYES_APPS[app]) switchEyesApp(app);
    });
  });

  // Bind app-btn clicks
  document.querySelectorAll(".app-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const app = btn.dataset.app;
      if (EYES_APPS[app]) switchEyesApp(app);
    });
  });

  // ====== Expand / Collapse center to fullscreen ======
  const elEyesExpandBtn = $("eyesExpandBtn");
  let isExpanded = false;

  function toggleExpanded(force) {
    isExpanded = typeof force === "boolean" ? force : !isExpanded;
    document.body.classList.toggle("eyes-expanded", isExpanded);
    if (elEyesExpandBtn) {
      elEyesExpandBtn.setAttribute("aria-pressed", String(isExpanded));
      const label = elEyesExpandBtn.querySelector(".expand-label");
      if (label) label.textContent = isExpanded ? "COLLAPSE" : "EXPAND";
      elEyesExpandBtn.title = isExpanded
        ? "Collapse back to 3-panel layout"
        : "Expand NASA Eyes to fullscreen";
    }
    // Notify the iframe it has been resized (some apps listen for this)
    try {
      window.dispatchEvent(new Event("resize"));
    } catch (e) {
      /* ignore */
    }
  }

  if (elEyesExpandBtn) {
    elEyesExpandBtn.addEventListener("click", () => toggleExpanded());
  }

  // Keyboard shortcuts: F or E to toggle, Esc to collapse
  document.addEventListener("keydown", (e) => {
    // Ignore if user is typing in a text field
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "Escape" && isExpanded) {
      e.preventDefault();
      toggleExpanded(false);
    } else if ((e.key === "f" || e.key === "F" || e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Don't conflict with browser's Ctrl+F
      // Check focus is not in iframe — we can't detect that, but the body keydown won't fire when iframe has focus
      e.preventDefault();
      toggleExpanded();
    }
  });

  window.IBONARIUM_toggleExpanded = toggleExpanded;

  // ====== Initial load + polling ======
  refresh();
  setInterval(refresh, REFRESH_MS);

  // Expose for debugging
  window.IBONARIUM = { refresh, switchEyesApp, EYES_APPS };
})();

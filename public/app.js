/// Register the service worker for offline support (network-first; see sw.js).
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const db = firebase.firestore();

  // Offline persistence: cached reads + queued writes that sync on reconnect.
  // Must run before any query. Fails harmlessly on multi-tab (failed-precondition)
  // or unsupported browsers (unimplemented) — app simply behaves online-only.
  db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

  // refs
  const viewLog = document.getElementById("view-log");
  const viewAdd = document.getElementById("view-add");
  const viewFoods = document.getElementById("view-foods");
  const viewMix = document.getElementById("view-mix");
  const navLog = document.getElementById("navLog");
  const navAdd = document.getElementById("navAdd");
  const navFoods = document.getElementById("navFoods");

  const dayName = document.getElementById("dayName");
  const dayDate = document.getElementById("dayDate");
  const totalCalories = document.getElementById("totalCalories");
  const mealsList = document.getElementById("mealsList");

  const prevDay = document.getElementById("prevDay");
  const nextDay = document.getElementById("nextDay");
  const todayButton = document.getElementById("todayButton");

  // log inputs
  const tefillinCheckbox = document.getElementById("tefillinCheckbox");
  const tefillinComment = document.getElementById("tefillinComment");
  const tefillinClear = document.getElementById("tefillinClear");
  const tefillinMic = document.getElementById("tefillinMic");

  const weightValue = document.getElementById("weightValue");

  const weightTrend = document.getElementById("weightTrend");
  
  const weightClear = document.getElementById("weightClear");
  const weightMic = document.getElementById("weightMic");
  const weightKb = document.getElementById("weightKb");
  
  const exerciseComment = document.getElementById("exerciseComment");
  const exerciseClear = document.getElementById("exerciseClear");
  const exerciseMic = document.getElementById("exerciseMic");

  
  const bikeMiles = document.getElementById("bikeMiles");
  const bikeSpeed = document.getElementById("bikeSpeed");

  // add view
  const addSearch = document.getElementById("addSearch");
  const addSearchMic = document.getElementById("addSearchMic");
  const addResults = document.getElementById("addResults");
  const addFoodName = document.getElementById("addFoodName");
  const addComment = document.getElementById("addComment");
  const addCalories = document.getElementById("addCalories");
  const addServingSize = document.getElementById("addServingSize");
  const addServing1 = document.getElementById("addServing1");
  const addServing2 = document.getElementById("addServing2");
  const addCalLabel = document.getElementById("addCalLabel");
  const addTotal = document.getElementById("addTotal");
  const addClear = document.getElementById("addClear");
  const addSave = document.getElementById("addSave");
  const addServingMic = document.getElementById("addServingMic");
  const addServingKb = document.getElementById("addServingKb");
  const addTntc = document.getElementById("addTntc");

  // foods view
  const foodsSearch = document.getElementById("foodsSearch");
  const foodsSearchMic = document.getElementById("foodsSearchMic");
  const foodsList = document.getElementById("foodsList");
  const foodsFoodName = document.getElementById("foodsFoodName");
  const foodsComment = document.getElementById("foodsComment");
  const foodsCalories = document.getElementById("foodsCalories");
  const foodsServingSize = document.getElementById("foodsServingSize");
  const foodsUnit = document.getElementById("foodsUnit");
  const foodsPerUnit = document.getElementById("foodsPerUnit");
  const foodsClear = document.getElementById("foodsClear");
  const foodsSave = document.getElementById("foodsSave");
  const foodsDelete = document.getElementById("foodsDelete");
  const foodsUnitG = document.getElementById("foodsUnitG");
  const foodsUnitEach = document.getElementById("foodsUnitEach");
  const foodsServingMic = document.getElementById("foodsServingMic");

    // UPC scanner refs
  const scanUpcBtn  = document.getElementById("scanUpcBtn");
  const upcModal    = document.getElementById("upcModal");
  const upcCloseBtn = document.getElementById("upcCloseBtn");
  const upcVideo    = document.getElementById("upcVideo");

  // Shabbat info refs
  const shabbatInfo    = document.getElementById("shabbatInfo");
  const shabbatCandles = document.getElementById("shabbatCandles");
  const shabbatParsha  = document.getElementById("shabbatParsha");

  const headerBanner = document.getElementById("headerBanner");

  // state
  let currentDate = new Date();
  let currentMeal = "breakfast";
  let foodsCache = [];
  let currentFoodId = null;
  let editingEntry = null;
  let suppressSave = false;

  const dNamesFull = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const mNamesFull = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const MEALS = ["breakfast","lunch","snack","dinner"];

  // Build the local YYYY-MM-DD key explicitly from local time so that late-night
  // / early-morning usage does not shift to the previous day (Monday showing
  // Sunday's meals).
  const fmt = d => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };
  const isToday = d => fmt(d) === fmt(new Date());

  function fmtNumber(n, decimals) {
    if (n === "" || n == null || isNaN(n)) return "";
    const v = Number(n);
    return Number.isInteger(v) ? String(v) : v.toFixed(decimals);
  }

  // location for Shabbat times (Elk Grove Village, IL)
  const SHABBAT_LAT = 42.0039;
  const SHABBAT_LON = -87.9703;

  const RED_BANNER_COLOR = "#dc2626";
  const YELLOW_BANNER_COLOR = "#ffff00";
  const BLUE_BANNER_COLOR = "#2563eb";

  // UPC scanner state
  let upcStream = null;
  let upcScanning = false;
  let upcDetector = null;

  function stopUpcCamera(){
    upcScanning = false;
    if (upcStream){
      upcStream.getTracks().forEach(t => t.stop());
      upcStream = null;
    }
  }

  function closeUpcModal(){
    upcModal.classList.add("hidden");
    stopUpcCamera();
  }

  async function openUpcScanner(){
    if (!("BarcodeDetector" in window)){
      return;
    }
    try {
      upcDetector = new BarcodeDetector({
        formats: ["ean_13","ean_8","upc_a","upc_e"]
      });
      upcStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      upcVideo.srcObject = upcStream;
      upcModal.classList.remove("hidden");
      upcScanning = true;
      requestAnimationFrame(upcScanLoop);
    } catch {}
  }

  async function upcScanLoop(){
    if (!upcScanning) return;
    try {
      const codes = await upcDetector.detect(upcVideo);
      if (codes.length > 0){
        const upc = codes[0].rawValue;
        upcScanning = false;
        await handleUpc(upc);
        closeUpcModal();
        return;
      }
    } catch {}
    requestAnimationFrame(upcScanLoop);
  }

  async function handleUpc(upc){
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(upc)}.json`
      );
      const data = await res.json();
      if (data.status !== 1){
        alert("UPC not found.");
        return;
      }

      const p = data.product || {};
      const n = p.nutriments || {};

      addFoodName.value = p.product_name || p.generic_name || "";
      addComment.value = [p.brands || "", p.quantity || ""]
        .filter(Boolean).join(" • ");

      let size = 0;
      let unit = "g";

      if (p.serving_size){
        const m = p.serving_size.match(/([\d.,]+)\s*(\w+)?/i);
        if (m){
          size = Number(m[1].replace(",", ".")) || 0;
          const u = (m[2] || "").toLowerCase();
          if (u.startsWith("g")) unit = "g";
          else if (u.startsWith("pc") || u.startsWith("piece")) unit = "each";
        }
      }

      if (!size){
        size = 100;
        unit = "g";
      }

      let calServing =
        n["energy-kcal_serving"] ||
        n["energy-kcal"] ||
        n["energy-kcal_100g"] || 0;
      calServing = Number(calServing) || 0;

      if (unit === "g"){
        addCalLabel.textContent = "Calories per gram";
        addServingSize.value = size;
        addCalories.value = size ? (calServing / size).toFixed(2) : "";
      } else {
        addCalLabel.textContent = "Calories per piece";
        addServingSize.value = 1;
        addCalories.value = Math.round(calServing);
      }

      updateAddTotal();
    } catch {
      alert("Error reading UPC.");
    }
  }

  function micAuto(input, btn) {
    input.addEventListener("focus", () => startMic(input, btn));
  }

  // Plain-language reasons for a voice failure. "aborted" is deliberate, so it stays silent.
  const VOICE_ERRORS = {
    "not-allowed":         "Microphone blocked. Allow the microphone for this app.",
    "service-not-allowed": "This browser blocks voice input for this app.",
    "audio-capture":       "No microphone found.",
    "network":             "Could not reach the speech service.",
    "no-speech":           "No speech heard.",
    "language-not-supported": "English voice input is not available."
  };
  let voiceMsgTimer = null;
  function showVoiceError(code) {
    let box = document.getElementById("voiceMsg");
    if (!box) {
      box = document.createElement("div");
      box.id = "voiceMsg";
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:9999;" +
        "background:#b91c1c;color:#fff;padding:10px 16px;border-radius:8px;font-size:16px;max-width:90%;text-align:center";
      document.body.appendChild(box);
    }
    box.textContent = "Voice: " + (VOICE_ERRORS[code] || "Did not start.") + " (" + code + ")";
    box.style.display = "block";
    clearTimeout(voiceMsgTimer);
    voiceMsgTimer = setTimeout(() => { box.style.display = "none"; }, 8000);
  }

  // Only one listening session at a time. A click on a field fires both
  // pointerdown and focus, which used to start two sessions that collided.
  let activeMic = null;
  function startMic(target, btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !btn || !voiceOn()) return;  // no mic button on screen for this field
    if (activeMic) {
      if (activeMic.target === target) return;
      activeMic.r.abort();
    }
    const r = new SR();
    const session = { r, target };
    activeMic = session;
    const finish = () => {
      if (activeMic === session) activeMic = null;
      if (!activeMic || activeMic.btn !== btn) btn.textContent = "🎤";
    };
    session.btn = btn;
    btn.textContent = "🎙️";
    r.lang = "en-US";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = e => {
      let transcript = e.results[0][0].transcript;
      // Normalize spoken numbers so "10.5" etc. work for numeric inputs.
      if (target.type === "number" || target.dataset.normalizeNumbers === "true") {
        const numbers = transcript.match(/-?\d+(\.\d+)?/g);
        transcript = numbers ? numbers.join(".") : transcript;
      }
      target.value = transcript;

      if (target === addSearch) {
        runAddSearch();
      } else if (target === foodsSearch) {
        runFoodsSearch();
      } else if (target === addServing1 || target === addServing2) {
        updateServingSize();
      }

      target.dispatchEvent(new Event("input"));
      target.dispatchEvent(new Event("blur"));
    };
    r.onerror = e => {
      finish();
      if (e.error !== "aborted") showVoiceError(e.error || "unknown");
    };
    r.onend = finish;
    try { r.start(); } catch (err) { finish(); showVoiceError(err.name || "unknown"); }
  }

  [
    [tefillinComment,tefillinMic],
    [weightValue,weightMic],
    [exerciseComment,exerciseMic],
    [addSearch,addSearchMic],
    [foodsSearch,foodsSearchMic],
    [addServing1,addServingMic],
    [addServing2,addServingMic],
    [foodsServingSize,foodsServingMic]
  ].forEach(([i,b])=>micAuto(i,b));

  // Re-activate mic on Windows: pointer events on the input itself also start mic
  // because some Windows browsers only deliver pointerdown reliably.
  function micPointer(input, btn) {
    input.addEventListener("pointerdown", () => startMic(input, btn));
  }
  [
    [tefillinComment,tefillinMic],
    [weightValue,weightMic],
    [exerciseComment,exerciseMic],
    [addSearch,addSearchMic],
    [foodsSearch,foodsSearchMic],
    [addServing1,addServingMic],
    [addServing2,addServingMic],
    [foodsServingSize,foodsServingMic]
    ].forEach(([i,b])=>micPointer(i,b));

  // The microphone buttons themselves: click to listen, click again to stop.
  [
    [tefillinComment,tefillinMic],
    [weightValue,weightMic],
    [exerciseComment,exerciseMic],
    [addSearch,addSearchMic],
    [foodsSearch,foodsSearchMic],
    [addServing1,addServingMic],
    [foodsServingSize,foodsServingMic]
  ].filter(([,b]) => b).forEach(([i,b]) => b.addEventListener("click", () => {
    if (activeMic && activeMic.btn === b) activeMic.r.stop();
    else startMic(i, b);
  }));

  const voiceSupported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  let voiceOff = false;
  try { voiceOff = localStorage.getItem("voiceOff") === "1"; } catch {}

  function voiceOn(){
    return voiceSupported && !voiceOff;
  }

  function applyVoiceMode(){
    const on = voiceOn();
    document.querySelectorAll('[id$="Mic"], [id$="Kb"]').forEach(b => b.classList.toggle("hidden", !on));
    [weightValue, addServing1, addServing2, addServingSize].forEach(i => i.setAttribute("inputmode", on ? "none" : "decimal"));
    document.getElementById("voiceIcon").textContent  = on ? "🎤" : "⌨️";
    document.getElementById("voiceLabel").textContent = on ? "Voice On" : "Voice Off";
  }

  document.getElementById("voiceSwitch").onclick = () => {
    if (!voiceSupported){
      alert("This browser does not support voice input. Open the app in Chrome, Edge or Safari to use it.");
      return;
    }
    voiceOff = voiceOn();
    try { localStorage.setItem("voiceOff", voiceOff ? "1" : "0"); } catch {}
    applyVoiceMode();
  };

  applyVoiceMode();

  tefillinClear.onclick = () => { tefillinComment.value=""; saveNotes(); };
  weightClear.onclick   = () => { weightValue.value=""; saveNotes(); };
  exerciseClear.onclick = () => { exerciseComment.value=""; saveNotes(); };

    tefillinCheckbox.onchange = saveNotes;
  tefillinComment.onblur    = saveNotes;
  weightValue.onblur        = () => { weightValue.setAttribute("inputmode", voiceOn() ? "none" : "decimal"); saveNotes(); };
  exerciseComment.onblur    = saveNotes;
  document.getElementById("bikeMilesX").onclick = () => { bikeMiles.value = ""; saveNotes(); };
  document.getElementById("bikeSpeedX").onclick = () => { bikeSpeed.value = ""; saveNotes(); };
  bikeMiles.onblur          = saveNotes;

  // Monthly bike-mile totals for the bike year (starts March 1) plus year to date
  const bikeTotals = document.getElementById("bikeTotals");
  async function showBikeTotals(){
    const now = new Date();
    const startYear = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
    const months = [];
    for (let d = new Date(startYear, 2, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth()+1, 1)) months.push(d);
    const start = fmt(months[0]);
    const end = fmt(new Date(now.getFullYear(), now.getMonth()+1, 1));
    const id = firebase.firestore.FieldPath.documentId();
    const s = await db.collection("DailyNotes").where(id, ">=", start).where(id, "<", end).get();
    const tot = {};
    s.forEach(d => {
      const m = d.data().BikeMiles;
      if (m != null && !isNaN(m)) tot[d.id.slice(0,7)] = (tot[d.id.slice(0,7)] || 0) + Number(m);
    });
    bikeTotals.innerHTML = months.map(m => {
      const key = fmt(m).slice(0,7);
      const name = m.toLocaleString("en-US", { month: "long", year: "numeric" });
      return `<div class="flex justify-between"><span>${name}</span><span class="font-semibold">${(tot[key]||0).toFixed(1)} mi</span></div>`;
    }).join("") + `<div class="flex justify-between border-t border-blue-300 mt-1 pt-1 font-bold"><span>Year to date</span><span>${Object.values(tot).reduce((a,b)=>a+b,0).toFixed(1)} mi</span></div>`;
    bikeTotals.classList.remove("hidden");
  }
  document.getElementById("bikeTotalsBtn").onclick = async () => {
    if (!bikeTotals.classList.contains("hidden")) { bikeTotals.classList.add("hidden"); return; }
    await saveNotes();
    try { await showBikeTotals(); } catch(e){ bikeTotals.textContent = "Could not load bike totals."; bikeTotals.classList.remove("hidden"); }
  };
  bikeSpeed.onblur          = saveNotes;
  weightKb.onclick = () => { weightValue.setAttribute("inputmode","decimal"); weightValue.focus(); };
  addServingKb.onclick = () => { addServing1.setAttribute("inputmode","decimal"); addServing2.setAttribute("inputmode","decimal"); addServingSize.setAttribute("inputmode","decimal"); addServing1.focus(); };
  addServing1.onblur = () => addServing1.setAttribute("inputmode", voiceOn() ? "none" : "decimal");
  addServing2.onblur = () => addServing2.setAttribute("inputmode", voiceOn() ? "none" : "decimal");
  addServingSize.onblur = () => addServingSize.setAttribute("inputmode", voiceOn() ? "none" : "decimal");;
  
  function clearAddForm(){
    addFoodName.value="";
    addComment.value="";
    addCalories.value="";
    addServing1.value="";
    addServing2.value="";
    addServingSize.value=1;
    addSearch.value="";
    addResults.innerHTML="";
    addTotal.value="";
    addCalLabel.textContent="Calories per gram";
    addTntc.checked = false;
    editingEntry = null;
    addSave.textContent = "Save";
  }

  addClear.onclick = () => {
    clearAddForm();
    try { quickFood.value = ""; quickCal.value = ""; quickTntc.checked = false; } catch(e){}
  };

   function showView(v){
    if (v !== "add") commitQuickAdd(false);
    if (v !== "add" && editingEntry) clearAddForm();
    viewLog.classList.add("hidden");
    viewAdd.classList.add("hidden");
    viewFoods.classList.add("hidden");
    viewMix.classList.add("hidden");
    if(v==="log") viewLog.classList.remove("hidden");
    if(v==="add") viewAdd.classList.remove("hidden");
    if(v==="foods") viewFoods.classList.remove("hidden");
    if(v==="mix") viewMix.classList.remove("hidden");
  }

  function pushView(v){
    history.pushState({view:v},"");
    showView(v);
  }

  window.onpopstate = () => showView(history.state?.view || "log");

  navLog.onclick  = () => pushView("log");
  navAdd.onclick  = () => { clearAddForm(); pushView("add"); };
  navFoods.onclick= () => { clearFoodsForm(); pushView("foods"); };

  document.querySelectorAll(".meal-toggle").forEach(b=>{
    b.onclick = () => {
      currentMeal = b.dataset.meal;
      document.querySelectorAll(".meal-toggle").forEach(x=>{
        x.style.backgroundColor = "white";
      });
      b.style.backgroundColor = "#dbeafe";
      clearAddForm();
    };
  });

  // Alt+C / Alt+S speed keys for Clear and Save on active view.
  document.addEventListener("keydown", e => {
    if (!e.altKey) return;
    const key = e.key.toLowerCase();
    if (key !== "c" && key !== "s") return;

    let clearBtn, saveBtn;
    if (!viewLog.classList.contains("hidden")) {
      clearBtn = null; saveBtn = null;
    } else if (!viewAdd.classList.contains("hidden")) {
      clearBtn = addClear; saveBtn = addSave;
    } else if (!viewFoods.classList.contains("hidden")) {
      clearBtn = foodsClear; saveBtn = foodsSave;
    }

    if (key === "c" && clearBtn) {
      e.preventDefault();
      clearBtn.click();
    } else if (key === "s" && saveBtn) {
      e.preventDefault();
      saveBtn.click();
    }
  });

function parseHolidayLabel(title){
  if (!title || title.startsWith("Erev")) return null;
  const roman = {I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8};
  let m;
  if (m = title.match(/^Chanukah: (\d+) Candle/)) return { label: `Chanukah ${m[1]}`, block: false };
  if (m = title.match(/^Rosh Hashana( \d+| II)?$/)) return { label: m[1] === " II" ? "Rosh Hashana 2" : "Rosh Hashana 1", block: true };
  if (title.includes("Yom Kippur")) return { label: "Yom Kippur", block: true };
  if (m = title.match(/^Sukkot (I|II|III|IV|V|VI|VII)\b/)) {
    if (title.includes("Hoshana Raba")) return { label: "Hoshana Rabbah", block: true };
    const n = roman[m[1]];
    return n <= 2 ? { label: `Succos ${n}`, block: true } : { label: `Chol Hamoed Succos ${n-2}`, block: true };
  }
  if (title.includes("Shmini Atzeret") || title.includes("Shemini Atzeret")) return { label: "Shmini Atzeres", block: true };
  if (title.includes("Simchat Torah")) return { label: "Simchas Torah", block: true };
  if (m = title.match(/^Pesach (I|II|III|IV|V|VI|VII|VIII)\b/)) {
    const n = roman[m[1]];
    if (n <= 2) return { label: `Pesach ${n}`, block: true };
    return (n >= 3 && n <= 6) ? { label: `Chol Hamoed Pesach ${n-2}`, block: true } : { label: `Pesach ${n}`, block: true };
  }
  if (m = title.match(/^Shavuot (I|II)$/)) return { label: `Shavuos ${roman[m[1]]}`, block: true };
  if (title.includes("Shavuot")) return { label: "Shavuos", block: true };
  if (title.includes("Tisha B'Av")) return { label: "Tisha B'Av", block: false };
  return null;
}

async function getHolidayInfo(gDate){
  const y = gDate.getFullYear();
  const m = gDate.getMonth() + 1;
  const d = gDate.getDate();
  const dateStr = `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  const url = `https://www.hebcal.com/hebcal?cfg=json&v=1&start=${dateStr}&end=${dateStr}&maj=on&min=on`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    for (const item of (data.items || [])){
      const info = parseHolidayLabel(item.title);
      if (info) return info;
    }
    return { block: false, label: null };
  } catch {
    return { block: false, label: null };
  }
}
  function applyTefillinDisable(shabbat, yomTov){
    // On Shabbos/Yom Tov disable ONLY the checkbox; the comment box, its clear
    // button, and the mic stay active (issue #9).
    const block = shabbat || yomTov;
    tefillinCheckbox.disabled = block;
    tefillinCheckbox.classList.toggle("opacity-40", block);
    if (block) tefillinCheckbox.checked = false;

    tefillinComment.disabled = false;
    tefillinClear.disabled = false;
    tefillinMic.disabled = false;
    tefillinComment.classList.remove("opacity-40");
    tefillinClear.classList.remove("opacity-40");
    tefillinMic.classList.remove("opacity-40");
  }

   async function getHolidayCandles(date){
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    const url = `https://www.hebcal.com/hebcal?cfg=json&v=1&maj=on&c=on&geo=pos&latitude=${SHABBAT_LAT}&longitude=${SHABBAT_LON}&tzid=America/Chicago&b=18&start=${y}-${m}-${d}&end=${y}-${m}-${d}`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      const candles = (data.items || []).find(i => i.category === "candles");
      return candles ? `Candle lighting (Elk Grove Village, IL): ${candles.title}` : "";
    } catch {
      return "";
    }
  }

 async function loadShabbatInfo(date){
    const dayOfWeek = date.getDay();
  if (dayOfWeek !== 5 && dayOfWeek !== 6){
   if (!shabbatInfo || !shabbatCandles || !shabbatParsha) return;
   const text = await getHolidayCandles(date);
   shabbatCandles.textContent = text;
   shabbatParsha.textContent = "";
   shabbatInfo.classList.toggle("hidden", !text);
   return;
  }

  if (!shabbatInfo || !shabbatCandles || !shabbatParsha) return;

  const gy = date.getFullYear();
  const gm = date.getMonth() + 1;
  const gd = date.getDate();
    const url = `https://www.hebcal.com/shabbat?cfg=json&geo=pos&latitude=${SHABBAT_LAT}&longitude=${SHABBAT_LON}&tzid=America/Chicago&b=18&M=on&gy=${gy}&gm=${gm}&gd=${gd}`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    const items = data.items || [];

    const candles = items.find(i => i.category === "candles");
    const parsha  = items.find(i => i.category === "parashat");

    shabbatCandles.textContent =
      (dayOfWeek === 5 && candles)
        ? `Candle lighting (Elk Grove Village, IL): ${candles.title}`
        : "";

    if (dayOfWeek === 6) shabbatCandles.textContent = await getHolidayCandles(date);

    shabbatParsha.textContent =
      parsha
        ? `Parsha: ${parsha.hebrew} / ${parsha.title}`
        : "";

    if (!shabbatCandles.textContent && !shabbatParsha.textContent){
      shabbatInfo.classList.add("hidden");
    } else {
      shabbatInfo.classList.remove("hidden");
    }
  } catch {
    shabbatInfo.classList.add("hidden");
  }
}


  function renderDate(){
    suppressSave = true;

    const d = currentDate;
    dayName.textContent = dNamesFull[d.getDay()];
    dayDate.textContent =
      `${mNamesFull[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    const bannerSymbol = document.getElementById("bannerSymbol");
    if (bannerSymbol){
      const dayNum = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      const isOU = dayNum % 2;
      bannerSymbol.textContent = isOU ? "Ⓤ" : "ב״ה";
      bannerSymbol.style.fontWeight = isOU ? "bold" : "normal";
      bannerSymbol.style.textShadow = isOU ? "none" : "0 0 1px currentColor";
      bannerSymbol.style.fontSize = isOU ? "1.25rem" : "1rem";
      bannerSymbol.style.top = isOU ? "auto" : "6px";
      bannerSymbol.style.bottom = isOU ? "6px" : "auto";
    }
    nextDay.classList.remove("invisible"); // forward arrow always visible (issue #8)
    todayButton.style.display = isToday(d) ? "none" : "inline-block";
    loadLog();
    loadNotes();
    loadShabbatInfo(d);

    suppressSave = false;
  }

 prevDay.onclick = () => {
    commitQuickAdd(false);
    currentDate.setDate(currentDate.getDate() - 1);
    renderDate();
    pushView("log");
  };

  nextDay.onclick = () => {
    commitQuickAdd(false);
    currentDate.setDate(currentDate.getDate() + 1);
    renderDate();
    pushView("log");
  };

  document.addEventListener("keydown", ev => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.shiftKey) return;
    const t = ev.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    ev.preventDefault();
    (ev.key === "ArrowLeft" ? prevDay : nextDay).onclick();
  });

  todayButton.onclick = () => {
    commitQuickAdd(false);
    currentDate = new Date();
    renderDate();
    pushView("log");
  };

  // foods
  function loadFoods(){
    db.collection("Foods").onSnapshot(s=>{
      foodsCache = s.docs.map(d=>({id:d.id, ...d.data()}));
      runFoodsSearch();
    });
  }

  function match(f,q){
    return (f.Food||"").toLowerCase().includes(q) ||
           (f.Comment||"").toLowerCase().includes(q);
  }

  // Foods store the total Calories for the serving (CaloriesPerServing) and the
  // ServingSize; the per-unit value (calories per gram/piece) is derived.
  function foodPerUnit(f){
    const cal = Number(f.CaloriesPerServing) || 0;
    const s   = Number(f.ServingSize) || 0;
    const per = s ? cal / s : cal;
    return per.toFixed(2);
  }

  function runFoodsSearch(){
    const q = foodsSearch.value.toLowerCase();
    const list = q ? foodsCache.filter(f=>match(f,q)) : [];
    foodsList.innerHTML = "";
    list.forEach(f=>{
      const b = document.createElement("button");
      b.className = "w-full text-left p-2 border-b border-blue-200 cursor-pointer";
      b.innerHTML = `
        <div class="font-medium">${f.Food}</div>
        <div class="text-xs text-blue-700">${f.Comment || ""}</div>
        <div class="text-xs text-blue-700">${foodPerUnit(f)} cal/${f.Unit}</div>
      `;
      b.onclick = () => {
        loadFoodEditor(f);
        foodsSearch.value = "";
        foodsList.innerHTML = "";
      };
      foodsList.appendChild(b);
    });
  }

  foodsSearch.oninput = runFoodsSearch;

  function loadFoodEditor(f){
    currentFoodId = f.id;
    foodsFoodName.value = f.Food;
    foodsComment.value  = f.Comment || "";

    foodsUnit.value = f.Unit || "g";

    foodsUnitG.style.backgroundColor =
      (foodsUnit.value === "g") ? "#dbeafe" : "white";
    foodsUnitEach.style.backgroundColor =
      (foodsUnit.value === "each") ? "#dbeafe" : "white";

    foodsCalories.value = f.CaloriesPerServing || 0;
    foodsServingSize.value = f.ServingSize || 1;

    const cal = Number(foodsCalories.value) || 0;
    const s   = Number(foodsServingSize.value) || 0;
    foodsPerUnit.value = s ? (cal / s).toFixed(2) : "";
    applyFoodsSpinner();
  }

  // add search
  function runAddSearch(){
    const q = addSearch.value.toLowerCase();
    const list = q ? foodsCache.filter(f=>match(f,q)).sort((a,b)=>(b.LastUsed||0)-(a.LastUsed||0)) : [];
    addResults.innerHTML = "";
    list.forEach(f=>{
      const b = document.createElement("button");
      b.className = "w-full text-left p-2 border-b border-blue-200 cursor-pointer focus:bg-blue-100 focus:outline-none";
      b.innerHTML = `
        <div class="font-medium">${f.Food}</div>
        <div class="text-xs text-blue-700">${f.Comment || ""}</div>
        <div class="text-xs text-blue-700">${foodPerUnit(f)} cal/${f.Unit}</div>
      `;
      b.onclick = () => {
        db.collection("Foods").doc(f.id).update({ LastUsed: Date.now() }).catch(()=>{});
        addFoodName.value = f.Food;
        addComment.value  = f.Comment || "";
        addCalories.value = foodPerUnit(f);
        addCalLabel.textContent =
          f.Unit === "g" ? "Calories per gram" : "Calories per piece";
        addServing1.value = "";
        addServing2.value = "";
        addServingSize.value = 1;
        addSearch.value = "";
        addResults.innerHTML = "";
        updateAddTotal();
        addServing1.focus();
      };
      addResults.appendChild(b);
    });
  }

  addSearch.oninput = runAddSearch;

  // down/up arrows move through the results; Enter accepts the highlighted food
  addSearch.addEventListener("keydown", ev => {
    if (ev.key !== "ArrowDown") return;
    const first = addResults.querySelector("button");
    if (first){ ev.preventDefault(); first.focus(); }
  });
  addResults.addEventListener("keydown", ev => {
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const b = ev.target.closest("button");
    const next = ev.key === "ArrowDown" ? b.nextElementSibling : b.previousElementSibling;
    if (next) next.focus();
    else if (ev.key === "ArrowUp") addSearch.focus();
  });

  // calc total (serving calories, integer)
  function updateServingSize(){
    const s1 = Number(addServing1.value) || 0;
    const s2 = Number(addServing2.value) || 0;
    const sum = s1 + s2;
    addServingSize.value = sum ? sum : 1;
    updateAddTotal();
  }

  function updateAddTotal(){
    const cal = Number(addCalories.value) || 0;
    const s   = Number(addServingSize.value) || 0;
    const t   = cal * s;
    addTotal.value = s ? Math.round(t) : "";
  }

  addServing1.oninput = updateServingSize;
  addServing2.oninput = updateServingSize;

  // foods per-unit calculator (2 decimals)
  function applyFoodsSpinner(){
    document.getElementById("foodsPerUnitLabel").textContent =
      foodsUnit.value === "each" ? "Calories per piece" : "Calories per gram";
    foodsServingSize.classList.toggle("no-spin", foodsUnit.value !== "each");
  }

  function updateFoodsPerUnit(){
    applyFoodsSpinner();
    const cal = Number(foodsCalories.value) || 0;
    const s   = Number(foodsServingSize.value) || 0;
    const per = s ? cal / s : 0;
    foodsPerUnit.value = s ? per.toFixed(2) : "";
  }

  applyFoodsSpinner();

  foodsCalories.oninput    = updateFoodsPerUnit;
  foodsServingSize.oninput = updateFoodsPerUnit;
  foodsUnit.onchange       = updateFoodsPerUnit;

   function startEditEntry(e, meal){
    clearAddForm();
    currentMeal = meal;
    document.querySelectorAll(".meal-toggle").forEach(b=>{
      b.style.backgroundColor = "white";
      if (b.dataset.meal === meal)
        b.style.backgroundColor = "#dbeafe";
    });

    addFoodName.value = e.Food || "";
    addComment.value  = e.Comment || "";
    addCalories.value = Number(e.CaloriesPerServing || 0).toFixed(2);
    addCalLabel.textContent =
      e.Unit === "g" ? "Calories per gram" : "Calories per piece";
    addServing1.value = "";
    addServing2.value = "";
    addServingSize.value = e.ServingSize || 1;
    addTntc.checked = !!e.TNTC;
    updateAddTotal();

    editingEntry = { id: e.id, meal: meal, Timestamp: e.Timestamp };
    addSave.textContent = "Update";
    pushView("add");
  }

  // save serving
  addSave.onclick = async () => {
    const quickAdded = commitQuickAdd(false);
    const name = addFoodName.value.trim();
    if (!name){
      if (quickAdded) addSearch.focus();
      return;
    }

    const tntc = addTntc.checked;
    const cal  = Number(addCalories.value) || 0; // per unit
    const s    = Number(addServingSize.value) || 0;
    const t    = cal * s;
    const unit = addCalLabel.textContent.includes("gram") ? "g" : "each";

    await db.collection("Logs").doc(fmt(currentDate))
          const entry = {
      Food: name,
      Comment: addComment.value.trim(),
      CaloriesPerServing: cal,
      ServingSize: s,
      TotalCalories: tntc ? 0 : Math.round(t),
      Unit: unit,
      TNTC: tntc,
      Timestamp: Date.now()
    };
    const dayRef = db.collection("Logs").doc(fmt(currentDate));
    const wasEditing = !!editingEntry;

    if (editingEntry && editingEntry.meal === currentMeal){
      entry.Timestamp = editingEntry.Timestamp;
      await dayRef.collection(currentMeal).doc(editingEntry.id).set(entry);
    } else {
      await dayRef.collection(currentMeal).add(entry);
      if (editingEntry){
        await dayRef.collection(editingEntry.meal).doc(editingEntry.id).delete();
      }
    }

    clearAddForm();
    loadLog();
    if (wasEditing) pushView("log");
    else addSearch.focus();
  };

  // quick add: one-time food for the current day and meal, not saved to Foods
  const quickFood = document.getElementById("quickFood");
  const quickCal  = document.getElementById("quickCal");
  const quickTntc = document.getElementById("quickTntc");
  // adds the quick-add entry if complete; returns true if it added one
  function commitQuickAdd(showAlert){
    try { quickFood; } catch(e){ return false; } // not set up yet at startup
    const name = quickFood.value.trim();
    const cal  = Number(quickCal.value) || 0;
    const tntc = quickTntc.checked;
    if (!name || (!tntc && cal <= 0)){
      if (showAlert) alert(tntc ? "Enter a food." : "Enter a food and its calories.");
      return false;
    }
    const day = fmt(currentDate), meal = currentMeal;
    quickFood.value = "";
    quickCal.value = "";
    quickTntc.checked = false;
    db.collection("Logs").doc(day).collection(meal).add({
      Food: name,
      Comment: "",
      CaloriesPerServing: cal,
      ServingSize: 1,
      TotalCalories: tntc ? 0 : Math.round(cal),
      Unit: "each",
      TNTC: tntc,
      Timestamp: Date.now()
    }).then(() => loadLog());
    return true;
  }
  quickFood.onkeydown = quickCal.onkeydown = ev => {
    if (ev.key === "Enter"){ ev.preventDefault(); if (commitQuickAdd(true)) quickFood.focus(); }
  };

  // save notes

  // an Exercise entry of "tbs" in any upper/lower case becomes "TBS"
  function normalizeExercise(){
    if (/^tbs$/i.test(exerciseComment.value.trim())) exerciseComment.value = "TBS";
  }

  async function saveNotes(){
    if (suppressSave) return;
    normalizeExercise();
    await db.collection("DailyNotes").doc(fmt(currentDate)).set({
      Tefillin: tefillinCheckbox.checked,
      TefillinComment: tefillinComment.value.trim(),
      WeightValue: weightValue.value === "" ? null : Number(weightValue.value),
      ExerciseComment: exerciseComment.value.trim(),
      BikeMiles: bikeMiles.value === "" ? null : Number(bikeMiles.value),
      BikeSpeed: bikeSpeed.value === "" ? null : Number(bikeSpeed.value),
      Timestamp: Date.now()
    }, {merge:true});
  }

  async function loadNotes(){
    const holidayInfo = await getHolidayInfo(currentDate);
    const s = await db.collection("DailyNotes").doc(fmt(currentDate)).get();
    const d = s.exists ? s.data() : {};

    tefillinCheckbox.checked = !!d.Tefillin;
    tefillinComment.value    = d.TefillinComment || "";
    exerciseComment.value    = d.ExerciseComment || "";
    normalizeExercise();
    weightValue.value        = d.WeightValue != null ? d.WeightValue : "";
    bikeMiles.value          = d.BikeMiles != null ? fmtNumber(d.BikeMiles, 1) : "";
    bikeSpeed.value          = d.BikeSpeed != null ? fmtNumber(d.BikeSpeed, 1) : "";

    if (holidayInfo.label && !tefillinComment.value) {
      tefillinComment.value = holidayInfo.label;
    }

    const prevSnap = await db.collection("DailyNotes")
      .where(firebase.firestore.FieldPath.documentId(), "<", fmt(currentDate))
      .orderBy(firebase.firestore.FieldPath.documentId(), "desc")
      .limit(30)
      .get();
    let yWeight = null;
    for (const doc of prevSnap.docs) {
      const w = doc.data().WeightValue;
      if (w != null) { yWeight = w; break; }
    }
    const tWeight = d.WeightValue;
    if (weightTrend) {
      if (tWeight == null || yWeight == null) {
        weightTrend.textContent = "";
      } else if (tWeight < yWeight) {
        weightTrend.textContent = "👍";
      } else if (tWeight > yWeight) {
        weightTrend.textContent = "👎";
      } else {
        weightTrend.textContent = "👌";
      }
    } 
    }
  
  // log
  async function loadLog(){
    const key = fmt(currentDate);
    const shabbat = currentDate.getDay() === 6;
    const holidayInfo = await getHolidayInfo(currentDate);
    applyTefillinDisable(shabbat, holidayInfo.block);
    
    mealsList.innerHTML = "";
    let total = 0;
    let dayHasTntc = false;

    for (const meal of MEALS){
      const s = await db.collection("Logs").doc(key).collection(meal)
        .orderBy("Timestamp").get();

      const entries = s.docs.map(d=>({id:d.id, ...d.data()}));
      const mealTotal = entries.reduce((a,e)=>a+(e.TotalCalories||0),0);
      total += mealTotal;

      const hasTntc = entries.some(e => e.TNTC);
      if (hasTntc) dayHasTntc = true;

    const sec = document.createElement("div");
      sec.className = "border border-blue-300 rounded p-2";

      const head = document.createElement("div");
      head.className = "flex justify-between items-center cursor-pointer";
      head.innerHTML = `
        <div class="font-semibold text-blue-700">
          ${meal.charAt(0).toUpperCase()+meal.slice(1)} Servings
        </div>
        <div class="text-sm text-blue-700">${hasTntc ? ">" : ""}${mealTotal} cal</div>
      `;

      const body = document.createElement("div");
      body.className = "mt-2 space-y-2";

      entries.forEach(e=>{
        const row = document.createElement("div");
        row.className =
          "flex justify-between items-baseline border-b border-blue-200 pb-1 text-sm";
        row.innerHTML = `
          <div class="flex-1 truncate">
            <span class="font-medium">${e.Food}</span>
            <span class="text-blue-700">
              ${e.Comment ? ` – ${e.Comment}` : ""}
              ${e.ServingSize ? ` – ${e.ServingSize}` : ""}
            </span>
          </div>
          <div class="flex items-center gap-2">
            <div class="w-16 text-right font-bold text-blue-700">
              ${e.TNTC ? ">" : ""}${e.TotalCalories} cal
            </div>
                       <button class="edit-btn text-blue-700 font-bold text-lg cursor-pointer">
              ✎
            </button>
            <button class="text-red-600 font-bold text-lg cursor-pointer"
                    data-id="${e.id}" data-meal="${meal}">
              ✕
            </button>
          </div>
        `;
               row.querySelector(".edit-btn").onclick = () => startEditEntry(e, meal);
        body.appendChild(row);
      });

      head.onclick = () => {
        clearAddForm();
        pushView("add");
        currentMeal = meal;
        document.querySelectorAll(".meal-toggle").forEach(b=>{
          b.style.backgroundColor = "white";
          if (b.dataset.meal === meal)
            b.style.backgroundColor = "#dbeafe";
        });
      };

      sec.appendChild(head);
      sec.appendChild(body);
      mealsList.appendChild(sec);
    }

    mealsList.querySelectorAll("button[data-id]").forEach(btn=>{
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const meal = btn.dataset.meal;
        await db.collection("Logs")
          .doc(fmt(currentDate))
          .collection(meal)
          .doc(id)
          .delete();
        loadLog();
      };
    });

    totalCalories.textContent = `${dayHasTntc ? ">>" : ""}${total}`;
    
    if (headerBanner){
      if (dayHasTntc){
        headerBanner.style.backgroundColor = RED_BANNER_COLOR;
        headerBanner.style.color = "white";
      } else if (total >= 2000){
        headerBanner.style.backgroundColor = RED_BANNER_COLOR;
        headerBanner.style.color = "white";
      } else if (total >= 1800){
        headerBanner.style.backgroundColor = YELLOW_BANNER_COLOR;
        headerBanner.style.color = "#1e3a8a"; // dark blue for contrast on yellow
      } else {
        headerBanner.style.backgroundColor = BLUE_BANNER_COLOR;
        headerBanner.style.color = "white";
      }
      const arrowColor = headerBanner.style.backgroundColor === "rgb(255, 255, 0)" ? "black" : "white";
      prevDay.style.color = arrowColor;
      nextDay.style.color = arrowColor;
    }
  }

  // most recent weight
  async function loadMostRecentWeight(){
    const s = await db.collection("DailyNotes")
      .orderBy("Timestamp","desc").limit(1).get();
    if (!s.empty){
      const w = s.docs[0].data().WeightValue;
      if (w != null) weightValue.value = w;
    }
  }

   function clearFoodsForm(){
    currentFoodId = null;
    foodsFoodName.value="";
    foodsComment.value="";
    foodsCalories.value="";
    foodsServingSize.value="";
    foodsUnit.value="g";
    foodsPerUnit.value="";
    foodsSearch.value="";
    foodsList.innerHTML="";
    foodsUnitG.style.backgroundColor = "#dbeafe";
    foodsUnitEach.style.backgroundColor = "white";
    applyFoodsSpinner();
  }

  // foods clear/save
  foodsClear.onclick = () => { clearFoodsForm(); };
  foodsSave.onclick = async () => {
    const name = foodsFoodName.value.trim();
    if (!name) return;

    const cal  = Number(foodsCalories.value) || 0; // total calories for the serving
    const s    = Number(foodsServingSize.value) || 0;
    const unit = foodsUnit.value;

      await (currentFoodId ? db.collection("Foods").doc(currentFoodId) : db.collection("Foods").doc()).set({
      Food: name,
      Comment: foodsComment.value.trim(),
      CaloriesPerServing: cal,
      Unit: unit,
      ServingSize: s || 1
    });

        clearFoodsForm();
  };

  foodsDelete.onclick = async () => {
    if (!currentFoodId) return;
    const ok = confirm(`Delete "${foodsFoodName.value.trim()}" permanently? This cannot be undone.`);
    if (!ok) return;
    await db.collection("Foods").doc(currentFoodId).delete();
    clearFoodsForm();
  };

  foodsUnitG.onclick = () => {
    foodsUnit.value = "g";
    foodsUnitG.style.backgroundColor = "#dbeafe";
    foodsUnitEach.style.backgroundColor = "white";
    updateFoodsPerUnit();
  };

  foodsUnitEach.onclick = () => {
    foodsUnit.value = "each";
    foodsUnitEach.style.backgroundColor = "#dbeafe";
    foodsUnitG.style.backgroundColor = "white";
    updateFoodsPerUnit();
  };


  // XLSX backup download
  document.getElementById("downloadBackup").onclick = downloadBackup;

  async function downloadBackup(){
    const key = fmt(new Date());

    const foodsDoc = await db.collection("Backups").doc(key)
      .collection("Foods").doc("data").get();
    const foods = foodsDoc.exists ? foodsDoc.data().items : [];

    const logsDoc = await db.collection("Backups").doc(key)
      .collection("Logs").doc("data").get();
    const logs = logsDoc.exists ? logsDoc.data() : {};

    const logsRows = [];
    ["breakfast","lunch","snack","dinner"].forEach(meal=>{
      (logs[meal] || []).forEach(e=>{
        logsRows.push({
          Meal: meal,
          Food: e.Food,
          Comment: e.Comment || "",
          ServingSize: e.ServingSize || 0,
          TotalCalories: e.TotalCalories || 0,
          Unit: e.Unit || "",
          TNTC: e.TNTC ? true : false,
          Timestamp: e.Timestamp || "",
          CaloriesPerServing: e.CaloriesPerServing || 0
        });
      });
    });

    const notesDoc = await db.collection("DailyNotes").doc(key).get();
    const notes = notesDoc.exists ? notesDoc.data() : {};
    const notesRows = [{
      Tefillin: notes.Tefillin || false,
      TefillinComment: notes.TefillinComment || "",
      WeightValue: notes.WeightValue != null ? notes.WeightValue : "",
      ExerciseComment: notes.ExerciseComment || "",
      BikeMiles: notes.BikeMiles != null ? notes.BikeMiles : "",
      BikeSpeed: notes.BikeSpeed != null ? notes.BikeSpeed : ""
    }];

    const wb = XLSX.utils.book_new();
    const wsFoods = XLSX.utils.json_to_sheet(foods);
    const wsLogs  = XLSX.utils.json_to_sheet(logsRows);
    const wsNotes = XLSX.utils.json_to_sheet(notesRows);

    XLSX.utils.book_append_sheet(wb, wsFoods, "Foods");
    XLSX.utils.book_append_sheet(wb, wsLogs,  "Logs");
    XLSX.utils.book_append_sheet(wb, wsNotes, "DailyNotes");

    XLSX.writeFile(wb, `backup-${key}.xlsx`);
  }

  // restore tool
  document.getElementById("restoreBackup").onclick = restoreDeletedFood;

  async function restoreBackup(){
    const date = prompt("Enter backup date (YYYY-MM-DD)");
    if (!date) return;

    const foodsDoc = await db.collection("Backups").doc(date)
      .collection("Foods").doc("data").get();
    const logsDoc = await db.collection("Backups").doc(date)
      .collection("Logs").doc("data").get();

    if (!foodsDoc.exists){
      alert("Backup not found.");
      return;
    }

    const foods = foodsDoc.data().items || [];
    const logs  = logsDoc.data() || {};

    // clear active foods
    const foodsSnap = await db.collection("Foods").get();
    for (const d of foodsSnap.docs){
      await db.collection("Foods").doc(d.id).delete();
    }

    // restore foods
    for (const f of foods){
      await db.collection("Foods").doc(f.id).set({
        Food: f.Food,
        Comment: f.Comment || "",
        Unit: f.Unit,
        CaloriesPerServing: f.CaloriesPerServing,
        ServingSize: f.ServingSize || 1
      });
    }

    // clear logs for that date
    for (const meal of ["breakfast","lunch","snack","dinner"]){
      const snap = await db.collection("Logs").doc(date).collection(meal).get();
      for (const d of snap.docs){
        await db.collection("Logs").doc(date).collection(meal).doc(d.id).delete();
      }
    }

    // restore logs
    for (const meal of ["breakfast","lunch","snack","dinner"]){
      for (const e of (logs[meal] || [])){
        await db.collection("Logs").doc(date).collection(meal).doc(e.id).set({
          Food: e.Food,
          Comment: e.Comment || "",
          ServingSize: e.ServingSize || 0,
          TotalCalories: e.TotalCalories || 0,
          Unit: e.Unit || "",
          TNTC: e.TNTC || false,
          Timestamp: e.Timestamp || Date.now(),
          CaloriesPerServing: e.CaloriesPerServing || 0
        });
      }
    }

    // restore daily notes
    const notesDoc = await db.collection("Backups").doc(date)
      .collection("DailyNotes").doc("data").get();
    if (notesDoc.exists){
      const n = notesDoc.data();
      await db.collection("DailyNotes").doc(date).set({
        Tefillin: n.Tefillin || false,
        TefillinComment: n.TefillinComment || "",
        WeightValue: n.WeightValue != null ? n.WeightValue : null,
        ExerciseComment: n.ExerciseComment || "",
        BikeMiles: n.BikeMiles != null ? n.BikeMiles : null,
        BikeSpeed: n.BikeSpeed != null ? n.BikeSpeed : null,
        Timestamp: n.Timestamp || Date.now()
      }, {merge:true});
    }

    alert("Restore complete.");
    loadLog();
    loadNotes();
  }

   async function restoreDeletedFood(){
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const date = prompt("Restore from which backup date? (YYYY-MM-DD)", fmt(y));
    if (!date) return;

    const foodsDoc = await db.collection("Backups").doc(date)
      .collection("Foods").doc("data").get();
    if (!foodsDoc.exists){
      alert("No backup found for that date.");
      return;
    }

    const current = await db.collection("Foods").get();
    const currentIds = new Set(current.docs.map(d => d.id));
    const missing = (foodsDoc.data().items || []).filter(f => !currentIds.has(f.id));

    if (!missing.length){
      alert("Nothing to restore. Your list already has every food in that backup.");
      return;
    }

    const menu = missing.map((f, i) => `${i + 1}. ${f.Food}`).join("\n");
    const pick = prompt(`Foods in that backup that your list no longer has:\n\n${menu}\n\nType the number to restore:`);
    if (!pick) return;

    const food = missing[Number(pick) - 1];
    if (!food){
      alert("That number is not on the list.");
      return;
    }

    const { id, ...data } = food;
    await db.collection("Foods").doc(id).set(data);
    alert(`Restored "${food.Food}".`);
  }

    // ---- SPIN ARROWS: only for per-piece foods on the Servings screen ----
  function applyServingSpinners(){
    const piece = addCalLabel.textContent.includes("piece");
    [addServing1, addServing2, addServingSize].forEach(i => i.classList.toggle("no-spin", !piece));
  }
  new MutationObserver(applyServingSpinners)
    .observe(addCalLabel, { childList: true, characterData: true, subtree: true });
  applyServingSpinners();

  // ---- MIXED CEREAL ----
  const MIX_ROWS = 12;
  const mixSearch   = document.getElementById("mixSearch");
  const mixResults  = document.getElementById("mixResults");
  const mixRowsEl   = document.getElementById("mixRows");
  const mixTotalG   = document.getElementById("mixTotalG");
  const mixTotalCal = document.getElementById("mixTotalCal");
  const mixCalPerG  = document.getElementById("mixCalPerG");
  let mixRows = [];

  function mixCal(r){ return (Number(r.g) || 0) * r.perG; }

  function updateMixTotals(){
    let g = 0, cal = 0;
    mixRows.forEach(r => { g += Number(r.g) || 0; cal += mixCal(r); });
    mixTotalG.textContent   = Math.round(g * 10) / 10;
    mixTotalCal.textContent = Math.round(cal);
    mixCalPerG.textContent  = g ? (cal / g).toFixed(2) : "—";
  }

  function saveMix(){
    db.collection("Mix").doc("cereal").set({ rows: mixRows }).catch(()=>{});
  }

  function renderMix(){
    mixRowsEl.innerHTML = "";
    for (let i = 0; i < MIX_ROWS; i++){
      const r = mixRows[i];
      const row = document.createElement("div");
      row.className = "flex items-center gap-1 px-1 py-1 border-t border-blue-100 h-8";
      if (r){
        const name = document.createElement("div");
        name.className = "flex-1 truncate";
        name.textContent = r.name;
        const per = document.createElement("div");
        per.className = "w-12 text-right";
        per.textContent = r.perG.toFixed(2);
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = "0.1";
        inp.setAttribute("inputmode", "decimal");
        inp.className = "no-spin w-14 border border-blue-300 rounded px-1 text-center text-xs";
        inp.value = r.g || "";
        const cal = document.createElement("div");
        cal.className = "w-12 text-right";
        cal.textContent = Number(r.g) ? Math.round(mixCal(r)) : "";
        const del = document.createElement("button");
        del.className = "w-5 text-red-600 font-bold cursor-pointer";
        del.textContent = "✕";
        inp.oninput = () => {
          r.g = inp.value;
          cal.textContent = Number(r.g) ? Math.round(mixCal(r)) : "";
          updateMixTotals();
          syncCerealFood();
        };
        inp.onchange = saveMix;
        inp.onkeydown = ev => { if (ev.key === "Enter") mixSearch.focus(); };
        del.onclick = () => { mixRows.splice(i, 1); renderMix(); saveMix(); syncCerealFood(); };
        row.append(name, per, inp, cal, del);
      }
      mixRowsEl.appendChild(row);
    }
    updateMixTotals();
  }

  function refreshMixFromFoods(){
    mixRows.forEach(r => {
      const f = foodsCache.find(x => x.id === r.foodId);
      if (f) r.perG = Number(foodPerUnit(f));
    });
  }

  function runMixSearch(){
    const q = mixSearch.value.toLowerCase();
    const list = q ? foodsCache.filter(f => f.Unit === "g" && match(f, q)) : [];
    mixResults.innerHTML = "";
    mixResults.classList.toggle("hidden", !list.length);
    list.forEach(f => {
      const b = document.createElement("button");
      b.className = "w-full text-left p-2 border-b border-blue-200 cursor-pointer";
      b.innerHTML = `
        <div class="font-medium">${f.Food}</div>
        <div class="text-xs text-blue-700">${f.Comment || ""}</div>
        <div class="text-xs text-blue-700">${foodPerUnit(f)} cal/g</div>
      `;
      b.onclick = () => addMixCereal(f);
      mixResults.appendChild(b);
    });
  }

  function addMixCereal(f){
    mixSearch.value = "";
    runMixSearch();
    let i = mixRows.findIndex(r => r.foodId === f.id);
    if (i < 0){
      if (mixRows.length >= MIX_ROWS){
        alert("The table holds 12 cereals.");
        return;
      }
      mixRows.push({
        foodId: f.id,
        name: f.Comment ? `${f.Food} – ${f.Comment}` : f.Food,
        perG: Number(foodPerUnit(f)),
        g: ""
      });
      i = mixRows.length - 1;
      saveMix();
    }
    renderMix();
    mixRowsEl.children[i].querySelector("input").focus();
  }

  mixSearch.oninput = runMixSearch;

  // red X clears each search bar
  [addSearch, foodsSearch, mixSearch].forEach(inp => {
    document.getElementById(inp.id + "X").onclick = () => {
      inp.value = "";
      inp.dispatchEvent(new Event("input"));
      inp.focus();
    };
  });

  document.getElementById("mixReset").onclick = () => {
    if (!confirm("Clear all grams? The cereals stay in the table.")) return;
    mixRows.forEach(r => { r.g = ""; });
    renderMix();
    saveMix();
    syncCerealFood();
  };

  let cerealFoodId = null;
  let cerealTimer = null;

  function syncCerealFood(){
    clearTimeout(cerealTimer);
    cerealTimer = setTimeout(async () => {
      let g = 0, cal = 0;
      mixRows.forEach(r => { g += Number(r.g) || 0; cal += mixCal(r); });
      const perG = g ? Math.round((cal / g) * 100) / 100 : 0;
      if (!cerealFoodId){
        const old = foodsCache.find(f => f.Food === "Cereal" && f.Comment === "Mixed");
        cerealFoodId = old ? old.id : db.collection("Foods").doc().id;
      }
      try {
        await db.collection("Foods").doc(cerealFoodId).set({
          Food: "Cereal",
          Comment: "Mixed",
          CaloriesPerServing: perG,
          Unit: "g",
          ServingSize: 1
        }, { merge: true });
      } catch(e){}
    }, 800);
  }

  document.getElementById("navMix").onclick = () => {
    refreshMixFromFoods();
    renderMix();
    pushView("mix");
  };

  db.collection("Mix").doc("cereal").get().then(s => {
    mixRows = s.exists ? (s.data().rows || []) : [];
    renderMix();
  }).catch(() => { renderMix(); });

  // automatic backup (today)
  autoBackup();

  async function autoBackup(){
    const key = fmt(new Date());
    const stamp = Date.now();

    await db.collection("Backups").doc(key).set({
      Timestamp: stamp,
      Date: key
    }, {merge:true});

    const foods = await db.collection("Foods").get();
    const foodsData = foods.docs.map(d=>({id:d.id, ...d.data()}));
    await db.collection("Backups").doc(key).collection("Foods").doc("data")
      .set({items: foodsData});

    const allLogs = {};
    for (const meal of MEALS){
      const snap = await db.collection("Logs").doc(key).collection(meal).get();
      allLogs[meal] = snap.docs.map(x=>({id:x.id, ...x.data()}));
    }
    await db.collection("Backups").doc(key).collection("Logs").doc("data")
      .set(allLogs);

    const notesDoc = await db.collection("DailyNotes").doc(key).get();
    if (notesDoc.exists){
      await db.collection("Backups").doc(key).collection("DailyNotes").doc("data")
        .set(notesDoc.data());
    }
  }

  // UPC buttons
  if (scanUpcBtn){
    scanUpcBtn.onclick  = () => openUpcScanner();
  }
  if (upcCloseBtn){
    upcCloseBtn.onclick = () => closeUpcModal();
  }

  // init
  pushView("log");
  loadFoods();  // keep foodsCache warm for search (search renders nothing on empty query)
  renderDate();
 
  // Offline indicator
  const offlineBanner = document.getElementById("offlineBanner");
  if (offlineBanner) {
    const updateOnlineStatus = () =>
      offlineBanner.classList.toggle("hidden", navigator.onLine);
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);
    updateOnlineStatus();
  }
});

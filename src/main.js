import * as faceapi from "face-api.js";
import "./style.css";

const app = document.querySelector("#app");
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const MODEL_URL =
  "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

let tokenClient;
let accessToken = "";
let referenceFiles = [];
let referenceDescriptors = [];
let results = [];
let busy = false;

app.innerHTML = ` <header><div class="brand">◎ <span>My Face Finder</span></div><span class="privacy">ประมวลผลใบหน้าในเบราว์เซอร์</span></header> <main> <section class="intro"> <h1>ค้นหารูปที่มีใบหน้าคล้ายกัน</h1> <p>วางลิงก์โฟลเดอร์ Google Drive เพิ่มภาพต้นแบบ แล้วให้ระบบค้นหารูปที่ตรงกัน</p> </section> <section class="panel"> <div class="step"><b>1</b><h2>ลิงก์โฟลเดอร์ Google Drive</h2></div> <label for="folderUrl">วางลิงก์โฟลเดอร์ที่แชร์ให้คุณ</label> <input id="folderUrl" type="url" placeholder="https://drive.google.com/drive/folders/..." /> <p class="hint">บัญชี Google ที่เข้าสู่ระบบต้องมีสิทธิ์ดูโฟลเดอร์นี้อยู่แล้ว</p> <div class="step"><b>2</b><h2>เพิ่มภาพใบหน้าต้นแบบ</h2></div> <label class="upload" for="referenceInput"><strong>＋ เลือกภาพใบหน้าต้นแบบ</strong><span>แนะนำภาพหน้าตรงชัด ๆ ที่มีตี้เพียงคนเดียว ระบบจะใช้ใบหน้าแรกจากภาพแรกเป็นต้นแบบ ไม่ใช้เสื้อผ้าหรือฉากหลัง</span></label> <input id="referenceInput" type="file" accept="image/*" multiple hidden /> <div id="referencePreview" class="thumbs"></div> <div class="step"><b>3</b><h2>เริ่มค้นหา</h2></div> <button id="searchBtn" class="primary">เข้าสู่ระบบ Google และค้นหารูป</button> <p id="status" class="status" aria-live="polite">เมื่อกดค้นหา ระบบจะขออนุญาตอ่านไฟล์ใน Google Drive เท่านั้น</p> </section> <section class="panel"> <h2>ภาพที่ค้นพบ <span id="resultCount" class="count">0 ภาพ</span></h2> <p class="hint">ผลลัพธ์จะเรียงจากใบหน้าที่มีความคล้ายมากไปน้อย</p> <div id="results" class="results empty">ยังไม่มีผลการค้นหา</div> </section> <section class="notice"> <strong>ความเป็นส่วนตัว</strong> <p>ใช้สิทธิ์ Google Drive แบบอ่านอย่างเดียว ภาพที่ดาวน์โหลดมาเพื่อวิเคราะห์และข้อมูลใบหน้าจะประมวลผลในเบราว์เซอร์ ไม่ส่งไปยังเซิร์ฟเวอร์ของแอป และไม่แก้ไขหรือลบไฟล์ต้นฉบับ</p> <p>ระบบอาจพลาดภาพที่ใบหน้าถูกบัง อยู่ไกล หรือหันข้างมาก และคะแนนเป็นเพียงค่าความคล้าย ไม่ใช่การยืนยันตัวบุคคล</p> </section> </main> <footer>My Face Finder · เวอร์ชันทดลอง</footer> `;

const $ = (id) => document.getElementById(id);
const status = (message, kind = "") => {
  $("status").textContent = message;
  $("status").className = `status ${kind}`;
};
const setBusy = (value) => {
  busy = value;
  $("searchBtn").disabled = value;
  $("searchBtn").textContent = value
    ? "กำลังค้นหา..."
    : "เข้าสู่ระบบ Google และค้นหารูป";
};

function getFolderId(url) {
  const match =
    url.match(/\/folders\/([a-zA-Z0-9_-]+)/) ||
    url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return match?.[1] || null;
}

$("referenceInput").addEventListener("change", (event) => {
  referenceFiles = [...referenceFiles, ...Array.from(event.target.files || [])];
  renderReferences();
  event.target.value = "";
});

function renderReferences() {
  $("referencePreview").innerHTML = "";
  referenceFiles.forEach((file, index) => {
    const url = URL.createObjectURL(file);
    const item = document.createElement("div");
    item.className = "thumb";
    item.innerHTML = `<img alt="ภาพต้นแบบ ${ index + 1 }" src="${url}"><button aria-label="ลบภาพ">×</button>`;
    item.querySelector("button").addEventListener("click", () => {
      URL.revokeObjectURL(url);
      referenceFiles.splice(index, 1);
      renderReferences();
    });
    $("referencePreview").append(item);
  });
}

async function loadModels() {
  status("กำลังเตรียมระบบตรวจจับใบหน้า...");
  await Promise.all([
    faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]);
}

async function descriptorFromBlob(blob, multiple = false) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  const detections = await faceapi
    .detectAllFaces(
      canvas,
      new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 })
    )
    .withFaceLandmarks()
    .withFaceDescriptors();
  return detections.map((d) => ({
    descriptor: d.descriptor,
    box: d.detection.box,
  }));
}

function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

async function getGoogleToken() {
  if (!CLIENT_ID || CLIENT_ID.includes("ใส่_")) {
    throw new Error(
      "ยังไม่ได้ตั้งค่า Google OAuth Client ID กรุณาทำตามคู่มือ SETUP.md"
    );
  }
  await new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = resolve;
    script.onerror = () =>
      reject(new Error("โหลดบริการเข้าสู่ระบบ Google ไม่สำเร็จ"));
    document.head.append(script);
  });
  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      include_granted_scopes: true,
      callback: (response) => {
        if (response.error) reject(new Error(response.error));
        else resolve(response.access_token);
      },
    });
    tokenClient.requestAccessToken({ prompt: "consent" });
  });
}

async function driveList(folderId, token) {
  const collected = [];
  const queue = [folderId];
  const visited = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);
    let pageToken = "";
    do {
      const params = new URLSearchParams({
        q: `'${current}' in parents and trashed = false`,
        pageSize: "1000",
        fields: "nextPageToken,files(id,name,mimeType,size,thumbnailLink)",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const response = await fetch(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!response.ok)
        throw new Error(
          `อ่านรายการไฟล์จาก Drive ไม่สำเร็จ (${response.status})`
        );
      const data = await response.json();
      for (const file of data.files || []) {
        if (file.mimeType === "application/vnd.google-apps.folder")
          queue.push(file.id);
        else if (file.mimeType?.startsWith("image/")) collected.push(file);
      }
      pageToken = data.nextPageToken || "";
    } while (pageToken);
  }
  return collected;
}

async function downloadDriveImage(file, token) {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent( file.id )}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!response.ok)
    throw new Error(
      `ดาวน์โหลดภาพ "${file.name}" ไม่สำเร็จ (${response.status})`
    );
  return await response.blob();
}

function renderResults() {
  $("resultCount").textContent = `${results.length} ภาพ`;
  const container = $("results");
  container.className = results.length ? "results" : "results empty";
  container.innerHTML = "";
  if (!results.length) {
    container.textContent = "ไม่พบภาพที่มีใบหน้าคล้ายกับภาพต้นแบบ";
    return;
  }
  results.forEach((item) => {
    const card = document.createElement("article");
    card.className = "result";
    const img = document.createElement("img");
    img.src = item.url;
    img.alt = item.file.name;
    const info = document.createElement("div");
    info.className = "result-info";
    const name = document.createElement("strong");
    name.textContent = item.file.name;
    const score = document.createElement("span");
    score.textContent = `ความคล้ายโดยประมาณ ${Math.round(item.score * 100)}%`;
    const link = document.createElement("a");
    link.href = `https://drive.google.com/file/d/${item.file.id}/view`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "เปิดใน Google Drive ↗";
    info.append(name, score, link);
    card.append(img, info);
    container.append(card);
  });
}

$("searchBtn").addEventListener("click", async () => {
  if (busy) return;
  const folderId = getFolderId($("folderUrl").value.trim());
  if (!folderId)
    return status("กรุณาวางลิงก์โฟลเดอร์ Google Drive ที่ถูกต้อง", "error");
  if (!referenceFiles.length)
    return status("กรุณาเพิ่มภาพใบหน้าต้นแบบอย่างน้อย 1 ภาพ", "error");
  setBusy(true);
  results.forEach((r) => URL.revokeObjectURL(r.url));
  results = [];
  renderResults();
  try {
    await loadModels();
    // ใช้เพียงใบหน้าแรกจากภาพต้นแบบภาพแรก เพื่อไม่ให้ใบหน้าคนอื่นในภาพอ้างอิง
    // กลายเป็นเป้าหมายร่วมในการค้นหา
    const referenceFaces = await descriptorFromBlob(referenceFiles[0]);
    if (!referenceFaces.length)
      throw new Error(
        "ไม่พบใบหน้าในภาพต้นแบบภาพแรก กรุณาใช้ภาพหน้าตรงที่เห็นใบหน้าชัดเจน"
      );
    referenceDescriptors = [referenceFaces[0].descriptor];
    if (referenceFiles.length > 1) {
      status(
        "ใช้ใบหน้าจากภาพต้นแบบภาพแรกเพียงภาพเดียว เพื่อป้องกันการจับคู่คนอื่น"
      );
    }
    status("กำลังเข้าสู่ระบบ Google...");
    accessToken = await getGoogleToken();
    status("กำลังอ่านรายการภาพในโฟลเดอร์และโฟลเดอร์ย่อย...");
    const images = await driveList(folderId, accessToken);
    if (!images.length)
      throw new Error(
        "ไม่พบไฟล์ภาพในโฟลเดอร์นี้ หรือบัญชีนี้ไม่มีสิทธิ์อ่านไฟล์"
      );
    let processed = 0;
    const matches = [];
    for (const file of images) {
      try {
        const blob = await downloadDriveImage(file, accessToken);
        const faces = await descriptorFromBlob(blob);
        let best = Infinity;
        for (const face of faces) {
          for (const reference of referenceDescriptors) {
            best = Math.min(best, distance(face.descriptor, reference));
          }
        }
        if (best < 0.48) {
          matches.push({
            file,
            blob,
            distance: best,
            score: Math.max(0, 1 - best / 1.2),
          });
        }
      } catch (err) {
        console.warn("ข้ามไฟล์ที่อ่านไม่ได้:", file.name, err);
      }
      processed++;
      status(
        `กำลังตรวจสอบภาพ ${processed}/${images.length} · พบภาพที่คล้าย ${matches.length} ภาพ`
      );
    }
    matches.sort((a, b) => a.distance - b.distance);
    results = matches.map((m) => ({ ...m, url: URL.createObjectURL(m.blob) }));
    renderResults();
    status(
      `ค้นหาเสร็จแล้ว ตรวจสอบ ${images.length} ภาพ พบภาพที่เข้าเกณฑ์ ${results.length} ภาพ`,
      "success"
    );
  } catch (error) {
    status(error.message || "เกิดข้อผิดพลาดระหว่างค้นหา", "error");
  } finally {
    setBusy(false);
  }
});

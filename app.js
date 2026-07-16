(() => {
  "use strict";

  const STORAGE_KEY = "scanner_mac_roteadores_v2";
  const OLD_STORAGE_KEY = "scanner_mac_roteadores_v1";
  const TARGET_KEY = "scanner_mac_target_v1";
  const MODEL_KEY = "scanner_mac_model_v1";
  const DEFAULT_TARGET = 30;
  const LEGACY_MODEL = "SEM MODELO";
  const MODELS = [
    "EG8010H",
    "RB705R3",
    "ONU 110",
    "TP-LINK XC220-G3",
    "ZTE ZXHN H1696A"
  ];

  const els = {
    preview: document.getElementById("preview"),
    videoPlaceholder: document.getElementById("videoPlaceholder"),
    startButton: document.getElementById("startButton"),
    stopButton: document.getElementById("stopButton"),
    photoButton: document.getElementById("photoButton"),
    photoInput: document.getElementById("photoInput"),
    scannerMessage: document.getElementById("scannerMessage"),
    cameraStatus: document.getElementById("cameraStatus"),
    manualForm: document.getElementById("manualForm"),
    manualInput: document.getElementById("manualInput"),
    manualAddButton: document.getElementById("manualAddButton"),
    modelSelector: document.getElementById("modelSelector"),
    currentModelText: document.getElementById("currentModelText"),
    modelLists: document.getElementById("modelLists"),
    totalCount: document.getElementById("totalCount"),
    targetCount: document.getElementById("targetCount"),
    progressText: document.getElementById("progressText"),
    progressBar: document.getElementById("progressBar"),
    exportButton: document.getElementById("exportButton"),
    clearButton: document.getElementById("clearButton"),
    targetInput: document.getElementById("targetInput"),
    toast: document.getElementById("toast"),
    videoWrap: document.querySelector(".video-wrap")
  };

  let records = loadRecords();
  let target = loadTarget();
  let selectedModel = loadSelectedModel();
  let reader = null;
  let controls = null;
  let scanning = false;
  let lastDecodedText = "";
  let lastDecodedAt = 0;
  let toastTimer = null;

  function loadRecords() {
    try {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(current)) return normalizeRecords(current);

      const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY) || "[]");
      if (!Array.isArray(old) || old.length === 0) return [];

      const migrated = normalizeRecords(old);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      return [];
    }
  }

  function normalizeRecords(items) {
    return items
      .filter((item) => item && item.mac)
      .map((item) => ({
        ...item,
        model: MODELS.includes(item.model) ? item.model : LEGACY_MODEL
      }));
  }

  function loadTarget() {
    const saved = Number(localStorage.getItem(TARGET_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_TARGET;
  }

  function loadSelectedModel() {
    const saved = localStorage.getItem(MODEL_KEY) || "";
    return MODELS.includes(saved) ? saved : "";
  }

  function saveRecords() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }

  function saveTarget() {
    localStorage.setItem(TARGET_KEY, String(target));
  }

  function saveSelectedModel() {
    if (selectedModel) localStorage.setItem(MODEL_KEY, selectedModel);
  }

  function cleanRaw(value) {
    return String(value || "")
      .trim()
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .toUpperCase();
  }

  function extractMac(rawValue) {
    const raw = cleanRaw(rawValue);
    if (!raw) return null;

    const separated = raw.match(/(?:^|[^0-9A-F])((?:[0-9A-F]{2}[\s:.-]){5}[0-9A-F]{2})(?:$|[^0-9A-F])/i);
    if (separated) {
      const hex = separated[1].replace(/[^0-9A-F]/gi, "");
      if (hex.length === 12) return formatMac(hex);
    }

    const candidates = raw.match(/[0-9A-F]{12}/gi) || [];
    if (candidates.length) {
      const macTagged = raw.match(/MAC[^0-9A-F]*([0-9A-F]{12})/i);
      return formatMac(macTagged ? macTagged[1] : candidates[0]);
    }

    const compact = raw.replace(/[^0-9A-F]/gi, "");
    if (compact.length === 12) return formatMac(compact);

    return null;
  }

  function formatMac(hex) {
    return hex
      .replace(/[^0-9A-F]/gi, "")
      .toUpperCase()
      .match(/.{1,2}/g)
      .join(":");
  }

  function selectModel(model) {
    if (!MODELS.includes(model)) return;

    selectedModel = model;
    saveSelectedModel();
    render();
    setScannerMessage(`Modelo selecionado: ${model}. Agora leia o código do MAC.`, "success");
    showToast(`Modelo atual: ${model}`, "success");
  }

  function requireModel() {
    if (selectedModel) return true;
    showToast("Selecione o modelo antes de ler o MAC.", "warning");
    setScannerMessage("Selecione um modelo para liberar a câmera e o cadastro.", "warning");
    document.querySelector(".model-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  }

  function addRecord(rawValue, source = "manual") {
    if (!requireModel()) return false;

    const raw = cleanRaw(rawValue);
    const mac = extractMac(raw);

    if (!raw) {
      showToast("Digite ou escaneie um código.", "warning");
      return false;
    }

    if (!mac) {
      els.manualInput.value = raw;
      els.manualInput.focus();
      setScannerMessage("Não encontrei um MAC válido. Confira o valor e corrija manualmente.", "warning");
      showToast("Código lido, mas o MAC não foi identificado.", "warning");
      return false;
    }

    const duplicate = records.find((item) => item.mac === mac);
    if (duplicate) {
      showToast(`MAC ${mac} já está em ${duplicate.model}.`, "warning");
      setScannerMessage(`Duplicado bloqueado: ${mac} já pertence à lista ${duplicate.model}.`, "warning");
      return false;
    }

    records.push({
      id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
      mac,
      raw,
      model: selectedModel,
      source,
      createdAt: new Date().toISOString()
    });

    saveRecords();
    render();
    feedbackSuccess();

    const modelTotal = getRecordsForModel(selectedModel).length;
    setScannerMessage(`MAC adicionado em ${selectedModel}: ${mac}`, "success");
    showToast(`✓ ${mac} → ${selectedModel} (${modelTotal} neste modelo)`, "success");

    if (records.length >= target) {
      showToast(`Lista concluída: ${records.length} aparelhos!`, "success");
    }

    return true;
  }

  function removeRecord(id) {
    records = records.filter((item) => item.id !== id);
    saveRecords();
    render();
    showToast("Registro removido.", "warning");
  }

  function clearRecords() {
    if (!records.length) return;
    const ok = window.confirm(`Apagar os ${records.length} MACs de todos os modelos?`);
    if (!ok) return;
    records = [];
    saveRecords();
    render();
    showToast("Todas as listas foram limpas.", "warning");
  }

  function getRecordsForModel(model) {
    return records.filter((item) => item.model === model);
  }

  function render() {
    const total = records.length;
    const percent = Math.min(100, (total / target) * 100);

    els.totalCount.textContent = String(total);
    els.targetCount.textContent = String(target);
    els.progressText.textContent = `${total} de ${target}`;
    els.progressBar.style.width = `${percent}%`;
    els.targetInput.value = String(target);
    els.exportButton.disabled = total === 0;
    els.clearButton.disabled = total === 0;

    renderModelSelector();
    renderModelLists();
    updateModelControls();
  }

  function renderModelSelector() {
    els.modelSelector.innerHTML = "";

    MODELS.forEach((model) => {
      const count = getRecordsForModel(model).length;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `model-option${selectedModel === model ? " active" : ""}`;
      button.setAttribute("aria-pressed", selectedModel === model ? "true" : "false");
      button.innerHTML = `
        <span class="model-option-name">${escapeHtml(model)}</span>
        <span class="model-option-count">${count}</span>
      `;
      button.addEventListener("click", () => selectModel(model));
      els.modelSelector.appendChild(button);
    });
  }

  function updateModelControls() {
    const hasModel = Boolean(selectedModel);
    els.currentModelText.textContent = hasModel ? selectedModel : "Nenhum selecionado";
    els.currentModelText.classList.toggle("selected", hasModel);
    els.startButton.disabled = !hasModel || scanning;
    els.photoButton.disabled = !hasModel;
    els.manualAddButton.disabled = !hasModel;
    els.manualInput.disabled = !hasModel;
    els.manualInput.placeholder = hasModel
      ? `MAC do modelo ${selectedModel}`
      : "Selecione um modelo primeiro";
  }

  function renderModelLists() {
    els.modelLists.innerHTML = "";
    const groups = [...MODELS];
    if (records.some((item) => item.model === LEGACY_MODEL)) groups.push(LEGACY_MODEL);

    groups.forEach((model) => {
      const modelRecords = getRecordsForModel(model);
      const section = document.createElement("section");
      section.className = `model-group${selectedModel === model ? " active-group" : ""}${model === LEGACY_MODEL ? " legacy-group" : ""}`;

      const header = document.createElement("div");
      header.className = "model-group-header";
      header.innerHTML = `
        <div class="model-group-title">
          <div>
            <h3>${escapeHtml(model)}</h3>
            <p>${model === LEGACY_MODEL ? "Registros da versão anterior" : `${modelRecords.length} aparelho${modelRecords.length === 1 ? "" : "s"}`}</p>
          </div>
          <span class="model-total">${modelRecords.length}</span>
        </div>
        <div class="model-group-actions"></div>
      `;

      const actions = header.querySelector(".model-group-actions");
      if (model !== LEGACY_MODEL) {
        const useButton = document.createElement("button");
        useButton.type = "button";
        useButton.className = "mini-btn";
        useButton.textContent = selectedModel === model ? "Em uso" : "Usar modelo";
        useButton.disabled = selectedModel === model;
        useButton.addEventListener("click", () => selectModel(model));
        actions.appendChild(useButton);
      }

      const exportModelButton = document.createElement("button");
      exportModelButton.type = "button";
      exportModelButton.className = "mini-btn mini-btn-success";
      exportModelButton.textContent = "Exportar";
      exportModelButton.disabled = modelRecords.length === 0;
      exportModelButton.addEventListener("click", () => exportCsv(model));
      actions.appendChild(exportModelButton);

      section.appendChild(header);

      if (modelRecords.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-model";
        empty.textContent = "Nenhum MAC registrado neste modelo.";
        section.appendChild(empty);
      } else {
        const list = document.createElement("div");
        list.className = "records-list";

        modelRecords
          .slice()
          .reverse()
          .forEach((record, reverseIndex) => {
            const index = modelRecords.length - reverseIndex;
            const date = new Date(record.createdAt);
            const sourceText = record.source === "camera"
              ? "câmera"
              : record.source === "foto"
                ? "foto"
                : "manual";

            const item = document.createElement("article");
            item.className = "record";
            item.innerHTML = `
              <div class="record-index">${index}</div>
              <div class="record-main">
                <div class="record-mac">${escapeHtml(record.mac)}</div>
                <div class="record-meta">${sourceText} • ${date.toLocaleString("pt-BR")}</div>
              </div>
              <button class="delete-record" type="button" aria-label="Remover ${escapeHtml(record.mac)}">✕</button>
            `;
            item.querySelector(".delete-record").addEventListener("click", () => removeRecord(record.id));
            list.appendChild(item);
          });

        section.appendChild(list);
      }

      els.modelLists.appendChild(section);
    });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function setCameraState(state, text) {
    els.cameraStatus.className = `status status-${state}`;
    els.cameraStatus.textContent = text;
  }

  function setScannerMessage(text, type = "") {
    els.scannerMessage.className = `message${type ? ` ${type}` : ""}`;
    els.scannerMessage.textContent = text;
  }

  function showToast(text, type = "") {
    clearTimeout(toastTimer);
    els.toast.textContent = text;
    els.toast.className = `toast show${type ? ` ${type}` : ""}`;
    toastTimer = setTimeout(() => {
      els.toast.className = "toast";
    }, 2800);
  }

  function feedbackSuccess() {
    if ("vibrate" in navigator) navigator.vibrate([80, 45, 100]);
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const context = new AudioCtx();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, context.currentTime);
      gain.gain.setValueAtTime(0.05, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.13);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.13);
    } catch {
      // Som é apenas um recurso extra.
    }
  }

  function ensureLibrary() {
    if (!window.ZXingBrowser) {
      throw new Error("A biblioteca do leitor não carregou. Verifique sua internet e recarregue a página.");
    }
  }

  async function startCamera() {
    if (scanning || !requireModel()) return;

    try {
      ensureLibrary();

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Este navegador não liberou acesso à câmera. Use HTTPS ou a opção Ler foto.");
      }

      reader = reader || new ZXingBrowser.BrowserMultiFormatReader();

      setScannerMessage(`Abrindo a câmera para o modelo ${selectedModel}...`);
      setCameraState("off", "Abrindo câmera");
      els.startButton.disabled = true;

      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      };

      controls = await reader.decodeFromConstraints(
        constraints,
        els.preview,
        (result) => {
          if (!result) return;

          const text = cleanRaw(result.getText ? result.getText() : result.text);
          const now = Date.now();

          if (text === lastDecodedText && now - lastDecodedAt < 2500) return;
          lastDecodedText = text;
          lastDecodedAt = now;

          addRecord(text, "camera");
        }
      );

      scanning = true;
      els.videoPlaceholder.hidden = true;
      els.videoWrap.classList.add("scanning");
      els.stopButton.disabled = false;
      setCameraState("on", "Câmera ativa");
      setScannerMessage(`Lendo MACs para ${selectedModel}. Aproxime o código e evite reflexos.`);
      updateModelControls();
    } catch (error) {
      scanning = false;
      els.stopButton.disabled = true;
      els.videoWrap.classList.remove("scanning");
      setCameraState("error", "Erro na câmera");
      setScannerMessage(cameraErrorMessage(error), "error");
      showToast(cameraErrorMessage(error), "error");
      updateModelControls();
    }
  }

  function cameraErrorMessage(error) {
    const name = error?.name || "";
    if (name === "NotAllowedError") {
      return "Permissão negada. Libere a câmera nas configurações do navegador.";
    }
    if (name === "NotFoundError") {
      return "Nenhuma câmera foi encontrada neste aparelho.";
    }
    if (name === "NotReadableError") {
      return "A câmera está ocupada por outro aplicativo.";
    }
    return error?.message || "Não foi possível iniciar a câmera.";
  }

  function stopCamera() {
    try {
      controls?.stop();
    } catch {
      // Ignora erros ao parar uma câmera já finalizada.
    }

    controls = null;
    scanning = false;
    els.preview.srcObject = null;
    els.videoPlaceholder.hidden = false;
    els.videoWrap.classList.remove("scanning");
    els.stopButton.disabled = true;
    setCameraState("off", "Câmera parada");
    setScannerMessage(selectedModel
      ? `Câmera encerrada. Modelo atual: ${selectedModel}.`
      : "Câmera encerrada.");
    updateModelControls();
  }

  async function scanPhoto(file) {
    if (!file || !requireModel()) return;

    try {
      ensureLibrary();
      if (scanning) stopCamera();

      setScannerMessage(`Analisando a foto para ${selectedModel}...`);
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.src = objectUrl;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
      });

      reader = reader || new ZXingBrowser.BrowserMultiFormatReader();
      const result = await reader.decodeFromImageElement(img);
      URL.revokeObjectURL(objectUrl);

      const text = result.getText ? result.getText() : result.text;
      addRecord(text, "foto");
    } catch {
      setScannerMessage("Nenhum código foi identificado na foto. Tente aproximar e melhorar a iluminação.", "error");
      showToast("Não consegui ler o código da foto.", "error");
    } finally {
      els.photoInput.value = "";
    }
  }

  function exportCsv(model = null) {
    const exportRecords = model ? getRecordsForModel(model) : records;
    if (!exportRecords.length) return;

    const ordered = exportRecords.slice().sort((a, b) => {
      const modelA = MODELS.indexOf(a.model);
      const modelB = MODELS.indexOf(b.model);
      if (modelA !== modelB) return modelA - modelB;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

    const counters = {};
    const rows = [["Nº no modelo", "Modelo", "MAC", "Código original", "Origem", "Data e hora"]];

    ordered.forEach((record) => {
      counters[record.model] = (counters[record.model] || 0) + 1;
      rows.push([
        String(counters[record.model]),
        record.model,
        record.mac,
        record.raw,
        record.source,
        new Date(record.createdAt).toLocaleString("pt-BR")
      ]);
    });

    const csv = "\uFEFF" + rows.map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")
    ).join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    const safeModel = model ? model.replace(/[^A-Z0-9]+/gi, "-").replace(/^-|-$/g, "") : "todos-modelos";
    link.href = url;
    link.download = `mac-roteadores-${safeModel}-${date}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast(model ? `Lista ${model} exportada.` : "Todas as listas foram exportadas.", "success");
  }

  els.startButton.addEventListener("click", startCamera);
  els.stopButton.addEventListener("click", stopCamera);
  els.photoButton.addEventListener("click", () => {
    if (requireModel()) els.photoInput.click();
  });
  els.photoInput.addEventListener("change", (event) => scanPhoto(event.target.files?.[0]));
  els.exportButton.addEventListener("click", () => exportCsv());
  els.clearButton.addEventListener("click", clearRecords);

  els.manualForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (addRecord(els.manualInput.value, "manual")) {
      els.manualInput.value = "";
    }
  });

  els.targetInput.addEventListener("change", () => {
    const value = Math.max(1, Math.min(9999, Number(els.targetInput.value) || DEFAULT_TARGET));
    target = value;
    saveTarget();
    render();
  });

  window.addEventListener("pagehide", () => {
    if (scanning) stopCamera();
  });

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  render();

  if (location.protocol !== "https:" && location.hostname !== "localhost") {
    setScannerMessage("Para usar a câmera ao vivo, publique o app em HTTPS. A leitura por foto continua disponível.", "warning");
  } else if (selectedModel) {
    setScannerMessage(`Modelo atual: ${selectedModel}. Você já pode iniciar a câmera.`, "success");
  }
})();

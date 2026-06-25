// --- Interaction Mechanics, User Actions, and UI Thread Context ---

const canvas = document.getElementById("simCanvas");
const ctx = canvas.getContext("2d");
const container = document.getElementById("canvas-container");

let components = [];
let connections = [];
let nextId = 1;
let selectedComponent = null;
let dragOffset = { x: 0, y: 0 };
let drawingWire = null;
let simInterval = null;

// Intent tracking: differentiates a clean static click from a position drag
let isMovingComponent = false;

function resize() {
  canvas.width = container.clientWidth;
  canvas.height = container.clientHeight;
  draw();
}
window.addEventListener("resize", resize);

function addNode(type) {
  let startX = 120;
  let startY = 120;
  while (true) {
    if (components.some((c) => c.x === startX && c.y === startY)) {
      startX += 20;
      startY += 20;
    } else {
      break;
    }
  }
  components.push(new Component(nextId++, type, startX, startY));
  stepSimulation();
}

function stepSimulation() {
  // 1. Pull-down behavior: Reset non-INPUT component inputs to false (OFF)
  components.forEach((comp) => {
    if (comp.type !== "INPUT") {
      comp.inputs.fill(false);
    }
  });

  // 2. Propagate signals across active connections
  connections.forEach((conn) => {
    const src = components.find((c) => c.id === conn.fromId);
    const dest = components.find((c) => c.id === conn.toId);
    if (src && dest) {
      dest.inputs[conn.inputIdx] = src.outputs[conn.outputIdx];
    }
  });

  // 3. Evaluate the logic states
  components.forEach((comp) => {
    if (comp.type !== "INPUT" && comp.type !== "OUTPUT") {
      comp.evaluate();
    } else if (comp.type === "OUTPUT") {
      comp.outputs[0] = comp.inputs[0];
    }
  });

  // 4. Update UI and cache draft state
  draw();
  setDirtyState(true);
  safeStorage.setItem(DRAFT_KEY, JSON.stringify(snapshotData()));
}

function startSim(speed) {
  stopSim();
  document.getElementById("btn-stop").classList.remove("active");
  if (speed === 1000) {
    document.getElementById("btn-1hz").classList.add("active");
    simInterval = setInterval(stepSimulation, 1000);
  } else {
    document.getElementById("btn-fast").classList.add("active");
    simInterval = setInterval(stepSimulation, 1000 / 60);
  }
}

function stopSim() {
  clearInterval(simInterval);
  document.getElementById("btn-1hz").classList.remove("active");
  document.getElementById("btn-fast").classList.remove("active");
  document.getElementById("btn-stop").classList.add("active");
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#222222";
  for (let x = 0; x < canvas.width; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  connections.forEach((conn) => {
    const src = components.find((c) => c.id === conn.fromId);
    const dest = components.find((c) => c.id === conn.toId);
    if (src && dest) {
      const srcPin = src.getPinCoords().outputs[conn.outputIdx];
      const destPin = dest.getPinCoords().inputs[conn.inputIdx];
      ctx.strokeStyle = src.outputs[conn.outputIdx] ? "#00ff00" : "#ff3333";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(srcPin.x, srcPin.y);
      ctx.bezierCurveTo(
        srcPin.x + 40,
        srcPin.y,
        destPin.x - 40,
        destPin.y,
        destPin.x,
        destPin.y,
      );
      ctx.stroke();
    }
  });

  if (drawingWire) {
    ctx.strokeStyle = "#aaaaaa";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(drawingWire.startX, drawingWire.startY);
    ctx.lineTo(drawingWire.curX, drawingWire.curY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  annotations.forEach((anno) => anno.draw(ctx));

  components.forEach((comp) => {
    ctx.fillStyle =
      comp.type === "INPUT" || comp.type === "OUTPUT" ? "#412285" : "#23395b";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.fillRect(comp.x, comp.y, comp.width, comp.height);
    ctx.strokeRect(comp.x, comp.y, comp.width, comp.height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (comp.type === "INPUT" || comp.type === "OUTPUT") {
      ctx.fillText(
        comp.type === "INPUT"
          ? comp.outputs[0]
            ? "ON (1)"
            : "OFF (0)"
          : comp.inputs[0]
            ? "ON (1)"
            : "OFF (0)",
        comp.x + comp.width / 2,
        comp.y + comp.height / 2,
      );
    } else {
      ctx.fillText(
        comp.type,
        comp.x + comp.width / 2,
        comp.y + comp.height / 2,
      );
    }

    const pins = comp.getPinCoords();
    ctx.fillStyle = "#ffffff";
    pins.inputs.forEach((pin) => {
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    pins.outputs.forEach((pin) => {
      ctx.fillStyle = comp.outputs[0] ? "#00ff00" : "#ff3333";
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

canvas.addEventListener("mousedown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  if (e.button === 2) return;

  console.log(`[Mouse Down] Canvas clicked at (${mx}, ${my})`);

  // 1. Check Annotation Layer Interception
  const annotationIntercepted = handleAnnotationMouseDown(mx, my);
  console.log(
    `[Mouse Down] Annotation Interception Status: ${annotationIntercepted}`,
  );

  if (annotationIntercepted) {
    draw();
    return;
  }

  // 2. Check Logic Components Selection
  for (let comp of components) {
    const pins = comp.getPinCoords();
    for (let i = 0; i < pins.outputs.length; i++) {
      if (Math.hypot(pins.outputs[i].x - mx, pins.outputs[i].y - my) < 8) {
        drawingWire = {
          fromId: comp.id,
          outputIdx: i,
          startX: pins.outputs[i].x,
          startY: pins.outputs[i].y,
          curX: mx,
          curY: my,
        };
        return;
      }
    }
  }
  for (let comp of components) {
    if (
      mx >= comp.x &&
      mx <= comp.x + comp.width &&
      my >= comp.y &&
      my <= comp.y + comp.height
    ) {
      selectedComponent = comp;
      dragOffset.x = mx - comp.x;
      dragOffset.y = my - comp.y;
      isMovingComponent = false; // Reset flag on mouse squeeze
      return;
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  // 1. Intercept for Markup Annotations Layer
  if (handleAnnotationMouseMove(mx, my)) {
    draw();
    return;
  }

  if (selectedComponent) {
    const targetX = Math.round((mx - dragOffset.x) / 20) * 20;
    const targetY = Math.round((my - dragOffset.y) / 20) * 20;

    // If the position grid coordinate changes, we are dragging
    if (targetX !== selectedComponent.x || targetY !== selectedComponent.y) {
      isMovingComponent = true;
    }

    selectedComponent.x = targetX;
    selectedComponent.y = targetY;
    draw();
  } else if (drawingWire) {
    drawingWire.curX = mx;
    drawingWire.curY = my;
    draw();
  }
});

canvas.addEventListener("mouseup", (e) => {
  console.log("[Mouse Up] Triggered");
  handleAnnotationMouseUp();

  if (selectedComponent) {
    // If the mouse hasn't moved significantly, it counts as a static selection tap toggle!
    if (!isMovingComponent && selectedComponent.type === "INPUT") {
      selectedComponent.outputs[0] = !selectedComponent.outputs[0];
      console.log(
        `[Mouse Up] Toggling INPUT state to: ${selectedComponent.outputs[0]}`,
      );
    }
    selectedComponent = null;
    stepSimulation();
  }

  if (drawingWire) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (let comp of components) {
      const pins = comp.getPinCoords();
      for (let i = 0; i < pins.inputs.length; i++) {
        if (Math.hypot(pins.inputs[i].x - mx, pins.inputs[i].y - my) < 8) {
          connections = connections.filter(
            (c) => !(c.toId === comp.id && c.inputIdx === i),
          );
          connections.push({
            fromId: drawingWire.fromId,
            outputIdx: drawingWire.outputIdx,
            toId: comp.id,
            inputIdx: i,
          });
          break;
        }
      }
    }
    drawingWire = null;
    stepSimulation();
  }
  if (selectedComponent) {
    // Intent Check: Toggle state only if it was treated as a clean static click
    if (!isMovingComponent && selectedComponent.type === "INPUT") {
      selectedComponent.outputs[0] = !selectedComponent.outputs[0];
    }

    selectedComponent = null;
    setDirtyState(true);
    safeStorage.setItem(DRAFT_KEY, JSON.stringify(snapshotData()));
    stepSimulation();
  }
});

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  // Intercept to check if we are removing an annotation markup element
  if (handleAnnotationRightClick(mx, my)) {
    stepSimulation();
    return;
  }

  // 1. Check if right-clicking directly along a Bézier connection curve
  for (let i = connections.length - 1; i >= 0; i--) {
    const conn = connections[i];
    const src = components.find((c) => c.id === conn.fromId);
    const dest = components.find((c) => c.id === conn.toId);

    if (src && dest) {
      const srcPin = src.getPinCoords().outputs[conn.outputIdx];
      const destPin = dest.getPinCoords().inputs[conn.inputIdx];

      // Control points matching your draw() function's bezierCurveTo layout
      const cp1x = srcPin.x + 40;
      const cp1y = srcPin.y;
      const cp2x = destPin.x - 40;
      const cp2y = destPin.y;

      // Sample 10 points along the cubic bezier curve for high precision hit detection
      let hitDetected = false;
      const steps = 10;

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;

        // Cubic Bézier formula explicitly matching the canvas draw calculation
        const bx =
          mt * mt * mt * srcPin.x +
          3 * mt * mt * t * cp1x +
          3 * mt * t * t * cp2x +
          t * t * t * destPin.x;
        const by =
          mt * mt * mt * srcPin.y +
          3 * mt * mt * t * cp1y +
          3 * mt * t * t * cp2y +
          t * t * t * destPin.y;

        // If the right-click is within 8 pixels of any sampled point along the curve
        if (Math.hypot(mx - bx, my - by) < 8) {
          hitDetected = true;
          break;
        }
      }

      if (hitDetected) {
        connections.splice(i, 1);
        stepSimulation();
        return; // Terminate cleanly so we don't also delete a background component
      }
    }
  }

  // 2. Fallback: Check if right-clicking a component body to delete the component
  for (let i = components.length - 1; i >= 0; i--) {
    const comp = components[i];
    if (
      mx >= comp.x &&
      mx <= comp.x + comp.width &&
      my >= comp.y &&
      my <= comp.y + comp.height
    ) {
      connections = connections.filter(
        (c) => c.fromId !== comp.id && c.toId !== comp.id,
      );
      components.splice(i, 1);
      break;
    }
  }
  stepSimulation();
});

canvas.addEventListener("dblclick", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  if (handleAnnotationDoubleClick(mx, my)) {
    stepSimulation();
  }
});

function clearCanvas() {
  components = [];
  connections = [];
  annotations = [];
  nextId = 1;
  stepSimulation();
  setDirtyState(true);
}

function updateDropdownMenu() {
  const selector = document.getElementById("circuit-select");
  selector.innerHTML = "";

  let optDraft = document.createElement("option");
  optDraft.value = "__draft";
  optDraft.textContent = "[Working Copy]";
  selector.appendChild(optDraft);

  safeStorage.getAllKeysWithPrefix(PREFIX).forEach((key) => {
    const profileId = key.substring(PREFIX.length);
    let opt = document.createElement("option");
    opt.value = profileId;
    opt.textContent = profileId;
    selector.appendChild(opt);
  });

  const activeId = safeStorage.getItem(ACTIVE_KEY) || "__draft";
  selector.value = activeId;
  if (activeId !== "__draft")
    document.getElementById("circuit-name").value = activeId;
}

function saveCurrentCircuitProfile() {
  let nameInput = document
    .getElementById("circuit-name")
    .value.trim()
    .replace(/[^\w\s-]/g, "");
  if (!nameInput) {
    alert("Please provide a valid name.");
    return;
  }

  safeStorage.setItem(PREFIX + nameInput, JSON.stringify(snapshotData()));
  safeStorage.setItem(ACTIVE_KEY, nameInput);
  setDirtyState(false);
  updateDropdownMenu();
}

function switchCircuit() {
  stopSim();
  const targetId = document.getElementById("circuit-select").value;
  safeStorage.setItem(ACTIVE_KEY, targetId);

  if (targetId === "__draft") {
    loadSnapshotData(JSON.parse(safeStorage.getItem(DRAFT_KEY))) ||
      clearCanvas();
  } else {
    loadSnapshotData(JSON.parse(safeStorage.getItem(PREFIX + targetId)));
    document.getElementById("circuit-name").value = targetId;
  }
  setDirtyState(false);
  draw();
}

function deleteCurrentCircuitProfile() {
  const targetId = document.getElementById("circuit-select").value;
  if (targetId === "__draft") return;
  if (confirm(`Delete profile "${targetId}"?`)) {
    safeStorage.removeItem(PREFIX + targetId);
    safeStorage.setItem(ACTIVE_KEY, "__draft");
    updateDropdownMenu();
    switchCircuit();
  }
}

function exportCircuit() {
  let name = document.getElementById("circuit-name").value.trim() || "circuit";
  const blob = new Blob([JSON.stringify(snapshotData(), null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/\s+/g, "_")}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importCircuit(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      loadSnapshotData(JSON.parse(e.target.result));
      safeStorage.setItem(ACTIVE_KEY, "__draft");
      stepSimulation();
      updateDropdownMenu();
    } catch (err) {
      alert("Error parsing layout file.");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}

// Runtime initialization sequence logic loop
resize();
const activeId = safeStorage.getItem(ACTIVE_KEY) || "__draft";
if (activeId === "__draft") {
  loadSnapshotData(JSON.parse(safeStorage.getItem(DRAFT_KEY)));
} else {
  if (!loadSnapshotData(JSON.parse(safeStorage.getItem(PREFIX + activeId))))
    safeStorage.setItem(ACTIVE_KEY, "__draft");
}
updateDropdownMenu();
setDirtyState(false);
draw();

// --- ADD THIS TO AUTO-RUN ON STARTUP ---
// Starts the engine in "Fast" mode by default. Change to 1000 if you want 1 Hz.
startSim(0);

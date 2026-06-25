// --- Interactive Annotation Layer (Boxes, Text, Arrows) ---

let annotations = [];
let selectedAnnotation = null;
let activeHandle = null; // Tracks 'body', 'start', or 'end'
let annoDragOffset = { x: 0, y: 0 };

const ANNO_TYPES = {
  BOX: "BOX",
  TEXT: "TEXT",
  ARROW: "ARROW",
};

class Annotation {
  constructor(type, x, y) {
    this.id = "anno_" + Date.now() + Math.random().toString(36).substr(2, 5);
    this.type = type;
    this.x = Math.round(x / 20) * 20;
    this.y = Math.round(y / 20) * 20;

    // Defaults based on type
    if (type === ANNO_TYPES.BOX) {
      this.width = 120;
      this.height = 80;
      this.color = "#ffb703";
    } else if (type === ANNO_TYPES.TEXT) {
      this.text = "Label Text";
      this.color = "#ffffff";
      this.fontSize = 16;
    } else if (type === ANNO_TYPES.ARROW) {
      this.targetX = this.x + 60;
      this.targetY = this.y + 60;
      this.color = "#00b4d8";
    }
  }

  draw(ctx) {
    ctx.save(); // <-- Freeze current global canvas style matrix state cleanly
    ctx.lineWidth = 2;

    if (this.type === ANNO_TYPES.BOX) {
      ctx.strokeStyle = this.color;
      ctx.strokeRect(this.x, this.y, this.width, this.height);

      // Draw resize handle if selected
      if (selectedAnnotation === this) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(this.x + this.width - 6, this.y + this.height - 6, 12, 12);
        ctx.strokeRect(
          this.x + this.width - 6,
          this.y + this.height - 6,
          12,
          12,
        );
      }
    } else if (this.type === ANNO_TYPES.TEXT) {
      ctx.fillStyle = this.color;
      ctx.font = `bold ${this.fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(this.text, this.x, this.y);

      if (selectedAnnotation === this) {
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.setLineDash([2, 2]);
        const metrics = ctx.measureText(this.text);
        ctx.strokeRect(
          this.x - 4,
          this.y - 4,
          metrics.width + 8,
          this.fontSize + 8,
        );
        ctx.setLineDash([]);
      }
    } else if (this.type === ANNO_TYPES.ARROW) {
      ctx.strokeStyle = this.color;
      ctx.fillStyle = this.color;

      // Draw line
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.targetX, this.targetY);
      ctx.stroke();

      // Draw arrow head
      const angle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
      ctx.beginPath();
      ctx.moveTo(this.targetX, this.targetY);
      ctx.lineTo(
        this.targetX - 12 * Math.cos(angle - Math.PI / 6),
        this.targetY - 12 * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        this.targetX - 12 * Math.cos(angle + Math.PI / 6),
        this.targetY - 12 * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fill();

      // Draw handle endpoints if selected
      if (selectedAnnotation === this) {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = this.color;
        // Tail
        ctx.fillRect(this.x - 4, this.y - 4, 8, 8);
        ctx.strokeRect(this.x - 4, this.y - 4, 8, 8);
        // Head
        ctx.fillRect(this.targetX - 4, this.targetY - 4, 8, 8);
        ctx.strokeRect(this.targetX - 4, this.targetY - 4, 8, 8);
      }
    }

    ctx.restore(); // <-- Unfreeze style state completely back to what it was
  }

  checkHit(mx, my) {
    if (this.type === ANNO_TYPES.BOX) {
      // Check resize corner handle
      if (
        Math.abs(mx - (this.x + this.width)) < 10 &&
        Math.abs(my - (this.y + this.height)) < 10
      ) {
        return "resize";
      }
      // Check edge hit for body drag
      const edgeThreshold = 6;
      const onLeft =
        Math.abs(mx - this.x) < edgeThreshold &&
        my >= this.y &&
        my <= this.y + this.height;
      const onRight =
        Math.abs(mx - (this.x + this.width)) < edgeThreshold &&
        my >= this.y &&
        my <= this.y + this.height;
      const onTop =
        Math.abs(my - this.y) < edgeThreshold &&
        mx >= this.x &&
        mx <= this.x + this.width;
      const onBottom =
        Math.abs(my - (this.y + this.height)) < edgeThreshold &&
        mx >= this.x &&
        mx <= this.x + this.width;

      if (onLeft || onRight || onTop || onBottom) return "body";
    } else if (this.type === ANNO_TYPES.TEXT) {
      // Approximate hit space using text canvas metrics box
      const canvasContext = document
        .getElementById("simCanvas")
        .getContext("2d");
      canvasContext.font = `bold ${this.fontSize}px sans-serif`;
      const w = canvasContext.measureText(this.text).width;
      if (
        mx >= this.x &&
        mx <= this.x + w &&
        my >= this.y &&
        my <= this.y + this.fontSize
      ) {
        return "body";
      }
    } else if (this.type === ANNO_TYPES.ARROW) {
      if (Math.hypot(mx - this.x, my - this.y) < 10) return "start";
      if (Math.hypot(mx - this.targetX, my - this.targetY) < 10) return "end";

      // Fallback line distance hit segment calculation
      const l2 =
        Math.pow(this.x - this.targetX, 2) + Math.pow(this.y - this.targetY, 2);
      if (l2 === 0) return null;
      let t =
        ((mx - this.x) * (this.targetX - this.x) +
          (my - this.y) * (this.targetY - this.y)) /
        l2;
      t = Math.max(0, Math.min(1, t));
      const dist = Math.hypot(
        mx - (this.x + t * (this.targetX - this.x)),
        my - (this.y + t * (this.targetY - this.y)),
      );
      if (dist < 8) return "body";
    }
    return null;
  }
}

// Intercept interface declarations for injection into canvas pipeline
function addAnnotation(type) {
  annotations.push(new Annotation(type, 160, 160));
  if (typeof draw === "function") draw();
}

function handleAnnotationMouseDown(mx, my) {
  activeHandle = null;
  console.log(
    `  -> [Annotations Check] Total elements present: ${annotations.length}`,
  );

  for (let i = annotations.length - 1; i >= 0; i--) {
    const hit = annotations[i].checkHit(mx, my);
    if (hit) {
      selectedAnnotation = annotations[i];
      activeHandle = hit;
      console.log(
        `  -> [Annotations Check] HIT detected on Annotation ID: ${selectedAnnotation.id}, Handle: ${hit}`,
      );

      if (hit === "body") {
        annoDragOffset.x = mx - selectedAnnotation.x;
        annoDragOffset.y = my - selectedAnnotation.y;
      } else if (hit === "end") {
        annoDragOffset.x = mx - selectedAnnotation.targetX;
        annoDragOffset.y = my - selectedAnnotation.targetY;
      }
      return true; // Stop loop and return confirmation
    }
  }

  console.log(
    "  -> [Annotations Check] No annotation hit. Passing control down.",
  );
  selectedAnnotation = null;
  return false;
}

function handleAnnotationMouseMove(mx, my) {
  if (!selectedAnnotation || !activeHandle) return false;

  const snap = (val) => Math.round(val / 20) * 20;

  if (activeHandle === "body") {
    selectedAnnotation.x = snap(mx - annoDragOffset.x);
    selectedAnnotation.y = snap(my - annoDragOffset.y); // Fixed: changed mx to my here
  } else if (activeHandle === "resize") {
    selectedAnnotation.width = Math.max(20, snap(mx - selectedAnnotation.x));
    selectedAnnotation.height = Math.max(20, snap(my - selectedAnnotation.y));
  } else if (activeHandle === "start") {
    selectedAnnotation.x = snap(mx);
    selectedAnnotation.y = snap(my);
  } else if (activeHandle === "end") {
    selectedAnnotation.targetX = snap(mx - annoDragOffset.x);
    selectedAnnotation.targetY = snap(my - annoDragOffset.y);
  }
  return true;
}

function handleAnnotationRightClick(mx, my) {
  for (let i = annotations.length - 1; i >= 0; i--) {
    if (annotations[i].checkHit(mx, my)) {
      annotations.splice(i, 1);
      selectedAnnotation = null;
      return true;
    }
  }
  return false;
}

function handleAnnotationDoubleClick(mx, my) {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const anno = annotations[i];
    if (anno.checkHit(mx, my)) {
      if (anno.type === ANNO_TYPES.TEXT) {
        const txt = prompt("Enter text markup properties:", anno.text);
        if (txt !== null) anno.text = txt;
      }
      const col = prompt("Enter color value (Hex or Color Name):", anno.color);
      if (col !== null) anno.color = col;
      return true;
    }
  }
  return false;
}

function handleAnnotationMouseUp() {
  activeHandle = null;
  // Keep selectedAnnotation active if you still want to see its handles
  // until they click somewhere else, but clearing activeHandle stops the drag!
}

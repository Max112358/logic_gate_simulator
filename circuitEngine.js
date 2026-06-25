// --- Core Computer Science Data Layer Structures ---

class Component {
  constructor(id, type, x, y) {
    this.id = id;
    this.type = type;
    this.x = Math.round(x / 20) * 20;
    this.y = Math.round(y / 20) * 20;
    this.width = 80;
    this.height = 50;
    this.inputs = [];
    this.outputs = [];

    if (type === "INPUT") {
      this.width = 40;
      this.height = 30;
      this.outputs = [false];
    } else if (type === "OUTPUT") {
      this.width = 40;
      this.height = 30;
      this.inputs = [false];
    } else if (type === "NOT") {
      this.inputs = [false];
      this.outputs = [true];
    } else {
      this.inputs = [false, false];
      this.outputs = [false];
    }
  }

  evaluate() {
    const in0 = this.inputs[0];
    const in1 = this.inputs[1];
    switch (this.type) {
      case "NOT":
        this.outputs[0] = !in0;
        break;
      case "AND":
        this.outputs[0] = in0 && in1;
        break;
      case "OR":
        this.outputs[0] = in0 || in1;
        break;
      case "NAND":
        this.outputs[0] = !(in0 && in1);
        break;
      case "NOR":
        this.outputs[0] = !(in0 || in1);
        break;
      case "XOR":
        this.outputs[0] = in0 !== in1;
        break;
      case "XNOR":
        this.outputs[0] = in0 === in1;
        break;
    }
  }

  getPinCoords() {
    let pins = { inputs: [], outputs: [] };
    this.inputs.forEach((_, i) => {
      pins.inputs.push({
        x: this.x,
        y: this.y + (this.height / (this.inputs.length + 1)) * (i + 1),
      });
    });
    this.outputs.forEach((_, i) => {
      pins.outputs.push({
        x: this.x + this.width,
        y: this.y + (this.height / (this.outputs.length + 1)) * (i + 1),
      });
    });
    return pins;
  }
}

// Packages runtime states into serialized objects
function snapshotData() {
  return {
    nextId,
    components: components.map((c) => ({
      id: c.id,
      type: c.type,
      x: c.x,
      y: c.y,
      inputs: c.inputs,
      outputs: c.outputs,
    })),
    connections,
    annotations: annotations.map((a) => ({
      type: a.type,
      x: a.x,
      y: a.y,
      width: a.width,
      height: a.height,
      text: a.text,
      color: a.color,
      fontSize: a.fontSize,
      targetX: a.targetX,
      targetY: a.targetY,
    })),
  };
}

// Rebuilds raw objects into active component entities
function loadSnapshotData(data) {
  if (!data) return false;
  components = data.components.map((c) => {
    const comp = new Component(c.id, c.type, c.x, c.y);
    comp.inputs = c.inputs;
    comp.outputs = c.outputs;
    return comp;
  });
  connections = data.connections;
  nextId = data.nextId || 1;
  // Rehydrate annotations data arrays safely
  annotations = [];
  if (data.annotations) {
    data.annotations.forEach((a) => {
      const anno = new Annotation(a.type, a.x, a.y);
      Object.assign(anno, a);
      annotations.push(anno);
    });
  }
  return true;
}

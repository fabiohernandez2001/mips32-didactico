export const NODE_WIDTH = 260;
const u32 = (value) => Number(value) >>> 0;

export const PORTS = {
  pc: { inputs: [{ id: "next", label: "siguiente PC", width: 32 }], outputs: [{ id: "value", label: "PC", width: 32 }] },
  instructionMemory: { inputs: [{ id: "address", label: "direcciÃ³n", width: 32 }], outputs: [{ id: "instruction", label: "instrucciÃ³n", width: 32 }] },
  fields: {
    inputs: [{ id: "instruction", label: "instrucciÃ³n", width: 32 }],
    outputs: [
      { id: "opcode", label: "op", width: 6 }, { id: "rs", label: "rs", width: 5 },
      { id: "rt", label: "rt", width: 5 }, { id: "rd", label: "rd", width: 5 },
      { id: "immediate", label: "inmediato", width: 16 }, { id: "funct", label: "funct", width: 6 },
      { id: "jumpIndex", label: "Ã­ndice salto", width: 26 },
    ],
  },
  registerFile: {
    inputs: [
      { id: "readRs", label: "registro rs", width: 5 }, { id: "readRt", label: "registro rt", width: 5 },
      { id: "writeRegister", label: "registro escritura", width: 5 }, { id: "writeData", label: "dato escritura", width: 32 },
      { id: "regWrite", label: "RegWrite", width: 1 },
    ],
    outputs: [{ id: "readData1", label: "dato 1", width: 32 }, { id: "readData2", label: "dato 2", width: 32 }],
  },
  control: {
    inputs: [{ id: "opcode", label: "op", width: 6 }],
    outputs: [
      { id: "regDst", label: "RegDst", width: 1 }, { id: "aluSrc", label: "ALUSrc", width: 1 },
      { id: "memToReg", label: "MemtoReg", width: 1 }, { id: "regWrite", label: "RegWrite", width: 1 },
      { id: "memRead", label: "MemRead", width: 1 }, { id: "memWrite", label: "MemWrite", width: 1 },
      { id: "branch", label: "Branch", width: 1 }, { id: "jump", label: "Jump", width: 1 },
      { id: "aluOp", label: "ALUOp", width: 2 },
    ],
  },
  aluControl: {
    inputs: [{ id: "aluOp", label: "ALUOp", width: 2 }, { id: "funct", label: "funct", width: 6 }],
    outputs: [{ id: "operation", label: "operaciÃ³n", width: 4 }],
  },
  mux2: {
    inputs: [
      { id: "a", label: "entrada A", width: "config" }, { id: "b", label: "entrada B", width: "config" },
      { id: "select", label: "selecciÃ³n", width: 1 },
    ],
    outputs: [{ id: "value", label: "salida", width: "config" }],
  },
  adder: { inputs: [{ id: "a", label: "sumando A", width: 32 }, { id: "b", label: "sumando B", width: 32 }], outputs: [{ id: "sum", label: "suma", width: 32 }] },
  signExtend: { inputs: [{ id: "value", label: "inmediato", width: 16 }], outputs: [{ id: "extended", label: "extendido", width: 32 }] },
  shiftLeft2: { inputs: [{ id: "value", label: "entrada", width: 32 }], outputs: [{ id: "shifted", label: "desplazado", width: 32 }] },
  alu: {
    inputs: [{ id: "a", label: "operando A", width: 32 }, { id: "b", label: "operando B", width: 32 }, { id: "operation", label: "ALUControl", width: 4 }],
    outputs: [{ id: "result", label: "resultado", width: 32 }, { id: "zero", label: "Zero", width: 1 }],
  },
  branchAnd: { inputs: [{ id: "branch", label: "Branch", width: 1 }, { id: "zero", label: "Zero", width: 1 }], outputs: [{ id: "taken", label: "tomar rama", width: 1 }] },
  jumpTarget: { inputs: [{ id: "index", label: "Ã­ndice", width: 26 }, { id: "pcPlus4", label: "PC + 4", width: 32 }], outputs: [{ id: "target", label: "destino", width: 32 }] },
  dataMemory: {
    inputs: [
      { id: "address", label: "direcciÃ³n", width: 32 }, { id: "writeData", label: "dato escritura", width: 32 },
      { id: "memRead", label: "MemRead", width: 1 }, { id: "memWrite", label: "MemWrite", width: 1 },
    ],
    outputs: [{ id: "readData", label: "dato leÃ­do", width: 32 }],
  },
  constant: { inputs: [], outputs: [{ id: "value", label: "constante", width: "config" }] },
  // Placeholders for the editor. getPortSpecs() resolves their configured pins.
  logicGate: { inputs: [{ id: "a", label: "entrada A", width: 1 }, { id: "b", label: "entrada B", width: 1 }], outputs: [{ id: "value", label: "salida", width: 1 }] },
  busSplitter: { inputs: [{ id: "value", label: "bus de entrada", width: "config" }], outputs: [] },
  busJoiner: { inputs: [], outputs: [{ id: "value", label: "bus de salida", width: "config" }] },
  moduleInput: { inputs: [], outputs: [{ id: "value", label: "entrada del mÃ³dulo", width: "config" }] },
  moduleOutput: { inputs: [{ id: "value", label: "salida del mÃ³dulo", width: "config" }], outputs: [] },
  module: { inputs: [], outputs: [] },
};

/**
 * Extensible graph contract:
 * - graph.modules contains reusable definitions { id, name, inputs, outputs, nodes, wires }.
 * - A module node selects one with config.definitionId. Its pin IDs/widths match that interface.
 * - moduleInput/moduleOutput boundary nodes use config { portId, width }.
 * - bus nodes use config { width, segments }; segments[0] is the least-significant slice (LSBâ†’MSB).
 */
const GATE_OPERATIONS = new Set(["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"]);
const UNSAFE_SIGNAL_IDS = new Set(Object.getOwnPropertyNames(Object.prototype));

function isSafeSignalId(id) {
  return typeof id === "string"
    && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)
    && !UNSAFE_SIGNAL_IDS.has(id);
}

function moduleList(moduleDefinitions) {
  if (moduleDefinitions instanceof Map) return [...moduleDefinitions.values()];
  if (Array.isArray(moduleDefinitions)) return moduleDefinitions;
  if (Array.isArray(moduleDefinitions?.modules)) return moduleDefinitions.modules;
  return [];
}

function findModuleDefinition(moduleDefinitions, id) {
  return moduleList(moduleDefinitions).find((definition) => definition?.id === id);
}

function normalizedOperation(node) {
  return String(node?.config?.operation || "").trim().toUpperCase();
}

function segmentLayout(node) {
  const segments = node?.config?.segments;
  if (!Array.isArray(segments) || segments.length === 0) return { error: `${node?.name || node?.type}: define al menos un segmento de bus.` };
  const ids = new Set();
  let offset = 0;
  const layout = [];
  for (const segment of segments) {
    if (!isSafeSignalId(segment?.id)) return { error: `${node.name || node.type}: el identificador de segmento Â«${segment?.id ?? ""}Â» no es vÃ¡lido o estÃ¡ reservado.` };
    if (segment.id === "value") return { error: `${node.name || node.type}: Â«valueÂ» estÃ¡ reservado para el bus completo; nombra cada segmento por separado.` };
    if (ids.has(segment.id)) return { error: `${node.name || node.type}: el segmento Â«${segment.id}Â» estÃ¡ repetido.` };
    ids.add(segment.id);
    const width = Number(segment.width);
    if (!Number.isInteger(width) || width < 1 || width > 32) return { error: `${node.name || node.type}: el ancho de Â«${segment.id}Â» debe estar entre 1 y 32 bits.` };
    layout.push({ ...segment, width, offset, high: offset + width - 1, low: offset });
    offset += width;
    if (offset > 32) return { error: `${node.name || node.type}: el ancho total del bus no puede superar 32 bits.` };
  }
  const configuredWidth = Number(node.config?.width ?? offset);
  if (!Number.isInteger(configuredWidth) || configuredWidth < 1 || configuredWidth > 32) {
    return { error: `${node.name || node.type}: el ancho total del bus debe estar entre 1 y 32 bits.` };
  }
  if (offset !== configuredWidth) {
    return { error: `${node.name || node.type}: los segmentos ordenados de menor a mayor bit (LSBâ†’MSB) suman ${offset} bits y deben sumar ${configuredWidth}.` };
  }
  return { width: configuredWidth, segments: layout };
}

export function getPortSpecs(node, moduleDefinitions = []) {
  if (!node) return null;
  const config = node.config || {};
  if (node.type === "logicGate") {
    const operation = normalizedOperation(node);
    if (!GATE_OPERATIONS.has(operation)) return null;
    const inputs = [{ id: "a", label: "entrada A", width: 1 }];
    if (operation !== "NOT") inputs.push({ id: "b", label: "entrada B", width: 1 });
    return { inputs, outputs: [{ id: "value", label: `salida ${operation}`, width: 1 }] };
  }
  if (node.type === "busSplitter" || node.type === "busJoiner") {
    const layout = segmentLayout(node);
    if (layout.error) return null;
    const segments = layout.segments.map((segment) => ({
      id: segment.id,
      label: `${segment.label || segment.id} Â· bits [${segment.high}:${segment.low}]`,
      width: segment.width,
    }));
    return node.type === "busSplitter"
      ? { inputs: [{ id: "value", label: `bus de entrada (${layout.width} bits)`, width: layout.width }], outputs: segments }
      : { inputs: segments, outputs: [{ id: "value", label: `bus reunido (${layout.width} bits; LSBâ†’MSB)`, width: layout.width }] };
  }
  if (node.type === "moduleInput") {
    const portId = String(config.portId || "entrada");
    return { inputs: [], outputs: [{ id: "value", label: config.label || `entrada ${portId}`, width: Number(config.width || 1) }] };
  }
  if (node.type === "moduleOutput") {
    const portId = String(config.portId || "salida");
    return { inputs: [{ id: "value", label: config.label || `salida ${portId}`, width: Number(config.width || 1) }], outputs: [] };
  }
  if (node.type === "module") {
    const definition = findModuleDefinition(moduleDefinitions, config.definitionId);
    if (!definition) return null;
    const normalizePorts = (ports) => Array.isArray(ports) ? ports.map((port) => port && ({ ...port, width: Number(port.width) })) : ports;
    return { inputs: normalizePorts(definition.inputs), outputs: normalizePorts(definition.outputs) };
  }
  return PORTS[node.type] || null;
}

export const NODE_INFO = {
  pc: { title: "Contador de programa (PC)", icon: "PC", color: "violet", description: "Guarda la direcciÃ³n de la instrucciÃ³n actual. Al final del ciclo recibe la direcciÃ³n de la siguiente instrucciÃ³n.", instructions: "Participa en todas las instrucciones." },
  instructionMemory: { title: "Memoria de instrucciones", icon: "ROM", color: "blue", description: "Busca la instrucciÃ³n situada en la direcciÃ³n que entrega el PC.", instructions: "Entrega cualquiera de las instrucciones cargadas." },
  fields: { title: "Campos de instrucciÃ³n", icon: "IR", color: "cyan", description: "Separa la palabra de instrucciÃ³n en opcode, registros, inmediato, funciÃ³n e Ã­ndice de salto.", instructions: "Permite decodificar las diez instrucciones del simulador." },
  registerFile: { title: "Banco de registros", icon: "REG", color: "teal", description: "Lee dos registros y puede escribir un resultado en un tercer registro. El registro $zero siempre contiene cero.", instructions: "Lee operandos de instrucciones R, addi, lw, sw y beq; escribe resultados cuando RegWrite estÃ¡ activo." },
  control: { title: "Unidad de control", icon: "CTRL", color: "orange", description: "Interpreta el opcode y activa las seÃ±ales que dirigen la ruta de datos.", instructions: "Selecciona el recorrido para add, sub, and, or, slt, addi, lw, sw, beq y j." },
  aluControl: { title: "Control de la ALU", icon: "ALU C", color: "orange", description: "Convierte ALUOp y el campo funct en la operaciÃ³n concreta de la ALU.", instructions: "Selecciona suma, resta, AND, OR o comparaciÃ³n con signo." },
  mux2: { title: "Multiplexor 2:1", icon: "MUX", color: "pink", description: "Deja pasar una de dos entradas. La seÃ±al de selecciÃ³n elige A cuando vale 0 y B cuando vale 1.", instructions: "Se usa para escoger registro destino, operando, dato de escritura o siguiente PC." },
  adder: { title: "Sumador de 32 bits", icon: "ADD", color: "blue", description: "Suma dos valores de 32 bits y entrega el resultado al siguiente bloque.", instructions: "Calcula PC + 4 y destinos de rama." },
  signExtend: { title: "ExtensiÃ³n de signo", icon: "SEXT", color: "cyan", description: "AmplÃ­a el inmediato de 16 a 32 bits conservando su signo.", instructions: "Se usa en addi, lw, sw y beq." },
  shiftLeft2: { title: "Desplazador a la izquierda", icon: "<< 2", color: "cyan", description: "Desplaza el valor dos posiciones a la izquierda, equivalente a multiplicarlo por cuatro.", instructions: "Alinea el desplazamiento de una rama a una direcciÃ³n de palabra." },
  alu: { title: "Unidad aritmÃ©tico-lÃ³gica (ALU)", icon: "ALU", color: "amber", description: "Realiza operaciones aritmÃ©ticas y lÃ³gicas con dos operandos y genera la condiciÃ³n Zero.", instructions: "Ejecuta add, sub, and, or, slt, addi, lw, sw y la comparaciÃ³n de beq." },
  branchAnd: { title: "LÃ³gica de rama", icon: "AND", color: "pink", description: "Activa el salto condicional cuando Branch y Zero valen 1.", instructions: "Decide si beq usa la direcciÃ³n de destino." },
  jumpTarget: { title: "Formador de destino de salto", icon: "JUMP", color: "violet", description: "Combina el Ã­ndice de 26 bits con los cuatro bits superiores de PC + 4 y aÃ±ade dos ceros.", instructions: "Calcula el destino de j." },
  dataMemory: { title: "Memoria de datos", icon: "RAM", color: "green", description: "Lee o escribe palabras de 32 bits usando direcciones de byte alineadas a cuatro bytes.", instructions: "Se activa con lw para leer y con sw para escribir." },
  constant: { title: "Constante", icon: "K", color: "slate", description: "Entrega un valor fijo configurable al resto del circuito.", instructions: "Puede usarse para valores como 4 en PC + 4." },
  logicGate: { title: "Compuerta lÃ³gica", icon: "LOG", color: "cyan", description: "Aplica AND, OR, NOT, NAND, NOR, XOR o XNOR a seÃ±ales de un bit.", instructions: "NOT usa una entrada; las demÃ¡s operaciones usan dos." },
  busSplitter: { title: "Divisor de bus", icon: "SPLIT", color: "blue", description: "Separa un bus en segmentos configurables, enumerados desde el bit menos significativo.", instructions: "Los segmentos se listan en orden LSBâ†’MSB y muestran el rango de bits." },
  busJoiner: { title: "Reunidor de bus", icon: "JOIN", color: "blue", description: "Concatena segmentos para formar un bus. El primer segmento ocupa los bits menos significativos.", instructions: "Conecta segmentos en orden LSBâ†’MSB; las etiquetas muestran cada rango." },
  moduleInput: { title: "Entrada de mÃ³dulo", icon: "IN", color: "teal", description: "Lleva una entrada declarada del mÃ³dulo al circuito interno.", instructions: "El identificador y ancho deben coincidir con la interfaz del mÃ³dulo." },
  moduleOutput: { title: "Salida de mÃ³dulo", icon: "OUT", color: "teal", description: "Entrega a la interfaz del mÃ³dulo el valor conectado desde su circuito interno.", instructions: "El identificador y ancho deben coincidir con la interfaz del mÃ³dulo." },
  module: { title: "MÃ³dulo reutilizable", icon: "MOD", color: "violet", description: "Instancia un mÃ³dulo combinacional definido por el usuario.", instructions: "Su interfaz proviene de la definiciÃ³n y puede contener mÃ³dulos anidados." },
};

export const PALETTE = [
  ["pc", "PC"], ["instructionMemory", "Memoria de instrucciones"], ["fields", "Campos de instrucciÃ³n"],
  ["registerFile", "Banco de registros"], ["control", "Unidad de control"], ["aluControl", "Control de ALU"],
  ["mux2", "Multiplexor 2:1"], ["adder", "Sumador"], ["signExtend", "ExtensiÃ³n de signo"],
  ["shiftLeft2", "Desplazador << 2"], ["alu", "ALU"], ["branchAnd", "LÃ³gica AND de rama"],
  ["jumpTarget", "Formador de salto"], ["dataMemory", "Memoria de datos"], ["constant", "Constante"],
];

let nextNodeId = 1;
let nextWireId = 1;
const nodeId = (prefix) => `${prefix}-${nextNodeId++}`;
const wireId = () => `wire-${nextWireId++}`;

export function createNode(type, x = 80, y = 80, extra = {}) {
  const defaults = {
    mux2: { width: 32 }, constant: { width: 32, value: 4 }, logicGate: { operation: "AND" },
    busSplitter: { width: 32, segments: [{ id: "low", label: "Bits bajos", width: 16 }, { id: "high", label: "Bits altos", width: 16 }] },
    busJoiner: { width: 32, segments: [{ id: "low", label: "Bits bajos", width: 16 }, { id: "high", label: "Bits altos", width: 16 }] },
    moduleInput: { portId: "entrada", width: 1 }, moduleOutput: { portId: "salida", width: 1 }, module: { definitionId: "" },
  };
  const config = { ...(defaults[type] || {}), ...(extra.config || {}) };
  const info = NODE_INFO[type];
  return { id: nodeId(type), type, name: extra.name || info?.title || type, x, y, config };
}

export function widthOf(node, port, moduleDefinitions = []) {
  const specs = getPortSpecs(node, moduleDefinitions);
  const spec = [...(specs?.inputs || []), ...(specs?.outputs || [])].find((item) => item.id === port);
  return spec?.width === "config" ? Number(node.config?.width || 32) : spec?.width;
}

export function createDefaultGraph() {
  nextNodeId = 1;
  nextWireId = 1;
  const nodes = [
    createNode("pc", 40, 430),
    createNode("instructionMemory", 340, 390),
    createNode("fields", 640, 390),
    createNode("control", 640, 40),
    createNode("registerFile", 950, 410),
    createNode("mux2", 1110, 180, { name: "MUX Â· registro destino", config: { width: 5 } }),
    createNode("signExtend", 1100, 760),
    createNode("shiftLeft2", 1370, 800),
    createNode("aluControl", 1370, 550),
    createNode("mux2", 1400, 340, { name: "MUX Â· operando ALU", config: { width: 32 } }),
    createNode("alu", 1690, 380),
    createNode("dataMemory", 1990, 400),
    createNode("mux2", 2260, 260, { name: "MUX Â· dato de escritura", config: { width: 32 } }),
    createNode("adder", 340, 790, { name: "Sumador Â· PC + 4" }),
    createNode("constant", 80, 830, { name: "Constante Â· 4", config: { width: 32, value: 4 } }),
    createNode("adder", 1690, 810, { name: "Sumador Â· destino de rama" }),
    createNode("branchAnd", 1990, 790),
    createNode("mux2", 2260, 560, { name: "MUX Â· rama", config: { width: 32 } }),
    createNode("jumpTarget", 1990, 40),
    createNode("mux2", 2560, 470, { name: "MUX Â· siguiente PC", config: { width: 32 } }),
  ];
  const byName = Object.fromEntries(nodes.map((node) => [node.name, node.id]));
  const byType = (type, index = 0) => nodes.filter((node) => node.type === type)[index].id;
  const pc = byType("pc");
  const imem = byType("instructionMemory");
  const fields = byType("fields");
  const control = byType("control");
  const regs = byType("registerFile");
  const regMux = byType("mux2", 0);
  const sign = byType("signExtend");
  const shift = byType("shiftLeft2");
  const aluControl = byType("aluControl");
  const aluMux = byType("mux2", 1);
  const alu = byType("alu");
  const memory = byType("dataMemory");
  const wbMux = byType("mux2", 2);
  const pc4 = byType("adder", 0);
  const four = byType("constant");
  const branchAdder = byType("adder", 1);
  const branchAnd = byType("branchAnd");
  const branchMux = byType("mux2", 3);
  const jump = byType("jumpTarget");
  const nextMux = byType("mux2", 4);
  const edges = [
    [pc, "value", imem, "address"], [pc, "value", pc4, "a"], [four, "value", pc4, "b"],
    [imem, "instruction", fields, "instruction"], [fields, "opcode", control, "opcode"],
    [fields, "rs", regs, "readRs"], [fields, "rt", regs, "readRt"],
    [fields, "rt", regMux, "a"], [fields, "rd", regMux, "b"], [control, "regDst", regMux, "select"],
    [regMux, "value", regs, "writeRegister"], [regs, "readData1", alu, "a"], [regs, "readData2", aluMux, "a"],
    [regs, "readData2", memory, "writeData"], [fields, "immediate", sign, "value"],
    [sign, "extended", aluMux, "b"], [control, "aluSrc", aluMux, "select"], [aluMux, "value", alu, "b"],
    [control, "aluOp", aluControl, "aluOp"], [fields, "funct", aluControl, "funct"],
    [aluControl, "operation", alu, "operation"], [alu, "result", memory, "address"],
    [control, "memRead", memory, "memRead"], [control, "memWrite", memory, "memWrite"],
    [alu, "result", wbMux, "a"], [memory, "readData", wbMux, "b"],
    [control, "memToReg", wbMux, "select"], [wbMux, "value", regs, "writeData"],
    [control, "regWrite", regs, "regWrite"], [sign, "extended", shift, "value"],
    [pc4, "sum", branchAdder, "a"], [shift, "shifted", branchAdder, "b"],
    [control, "branch", branchAnd, "branch"], [alu, "zero", branchAnd, "zero"],
    [pc4, "sum", branchMux, "a"], [branchAdder, "sum", branchMux, "b"], [branchAnd, "taken", branchMux, "select"],
    [fields, "jumpIndex", jump, "index"], [pc4, "sum", jump, "pcPlus4"],
    [branchMux, "value", nextMux, "a"], [jump, "target", nextMux, "b"],
    [control, "jump", nextMux, "select"], [nextMux, "value", pc, "next"],
  ];
  return {
    nodes,
    wires: edges.map(([from, fromPort, to, toPort]) => ({ id: wireId(), from, fromPort, to, toPort })),
    roles: { pc, instructionMemory: imem, registerFile: regs, dataMemory: memory },
  };
}

export function parseNumber(text) {
  const value = String(text ?? "").trim().replaceAll("_", "");
  if (!value) throw new Error("Falta un valor numÃ©rico.");
  let parsed;
  if (/^-?0x[\da-f]+$/i.test(value)) {
    const negative = value.startsWith("-");
    parsed = Number.parseInt(value.replace(/^-?0x/i, ""), 16) * (negative ? -1 : 1);
  } else if (/^-?0b[01]+$/i.test(value)) {
    const negative = value.startsWith("-");
    parsed = Number.parseInt(value.replace(/^-?0b/i, ""), 2) * (negative ? -1 : 1);
  } else {
    parsed = Number(value);
  }
  if (!Number.isSafeInteger(parsed)) throw new Error(`Â«${text}Â» no es un entero vÃ¡lido.`);
  return parsed;
}

const REGISTERS = (() => {
  const names = [
    "zero", "at", "v0", "v1", "a0", "a1", "a2", "a3", "t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7",
    "s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "t8", "t9", "k0", "k1", "gp", "sp", "fp", "ra",
  ];
  const map = new Map();
  names.forEach((name, index) => map.set(`$${name}`, index));
  map.set("$s8", 30);
  for (let index = 0; index < 32; index += 1) map.set(`$${index}`, index);
  return map;
})();

function parseRegister(value, line) {
  const register = REGISTERS.get(value.trim().toLowerCase());
  if (register === undefined) throw new Error(`LÃ­nea ${line}: registro no reconocido Â«${value.trim()}Â».`);
  return register;
}

function signedImmediate(value, line) {
  let parsed;
  try {
    parsed = parseNumber(value);
  } catch (error) {
    throw new Error(`LÃ­nea ${line}: inmediato no vÃ¡lido. ${error.message}`);
  }
  if (parsed < -32768 || parsed > 32767) throw new Error(`LÃ­nea ${line}: el inmediato debe estar entre -32768 y 32767.`);
  return parsed & 0xffff;
}

export function assembleProgram(source, startAddress) {
  const lines = String(source || "").split(/\r?\n/);
  const labels = new Map();
  const instructions = [];
  let address = u32(startAddress);
  if ((address & 3) !== 0) throw new Error("El PC inicial del programa debe estar alineado a 4 bytes.");

  lines.forEach((raw, index) => {
    let text = raw.replace(/#.*/, "").replace(/;.*/, "").trim();
    if (!text) return;
    const labelPattern = /^([\w.$]+):/;
    let match = text.match(labelPattern);
    while (match) {
      if (labels.has(match[1])) throw new Error(`LÃ­nea ${index + 1}: etiqueta repetida Â«${match[1]}Â».`);
      labels.set(match[1], address);
      text = text.slice(match[0].length).trim();
      if (!text) return;
      match = text.match(labelPattern);
    }
    instructions.push({ line: index + 1, address, text });
    address = u32(address + 4);
  });

  const assembled = instructions.map(({ line, address: pc, text }) => {
    const [mnemonicRaw, ...operandParts] = text.split(/\s+/);
    const mnemonic = mnemonicRaw.toLowerCase();
    const operands = operandParts.join(" ").split(",").map((part) => part.trim());
    const need = (count) => {
      if (operands.some((operand) => !operand)) throw new Error(`LÃ­nea ${line}: hay un operando vacÃ­o en ${mnemonic}.`);
      if (operands.length !== count) throw new Error(`LÃ­nea ${line}: ${mnemonic} requiere ${count} operandos.`);
    };
    let encoding = 0;
    let detail = { mnemonic, operands, sourceLine: line };
    if (["add", "sub", "and", "or", "slt"].includes(mnemonic)) {
      need(3);
      const [rd, rs, rt] = operands.map((operand) => parseRegister(operand, line));
      const funct = { add: 32, sub: 34, and: 36, or: 37, slt: 42 }[mnemonic];
      encoding = ((rs << 21) | (rt << 16) | (rd << 11) | funct) >>> 0;
      detail = { ...detail, rs, rt, rd };
    } else if (mnemonic === "addi") {
      need(3);
      const rt = parseRegister(operands[0], line);
      const rs = parseRegister(operands[1], line);
      const immediate = signedImmediate(operands[2], line);
      encoding = ((8 << 26) | (rs << 21) | (rt << 16) | immediate) >>> 0;
      detail = { ...detail, rs, rt, immediate };
    } else if (mnemonic === "lw" || mnemonic === "sw") {
      need(2);
      const rt = parseRegister(operands[0], line);
      const memoryOperand = operands[1].match(/^(-?(?:0x[\da-f_]+|0b[01_]+|\d[\d_]*))?\s*\(\s*(\$[\w]+)\s*\)$/i);
      if (!memoryOperand) throw new Error(`LÃ­nea ${line}: usa el formato ${mnemonic} $rt, desplazamiento($base).`);
      const rs = parseRegister(memoryOperand[2], line);
      const immediate = signedImmediate(memoryOperand[1] || "0", line);
      const opcode = mnemonic === "lw" ? 35 : 43;
      encoding = ((opcode << 26) | (rs << 21) | (rt << 16) | immediate) >>> 0;
      detail = { ...detail, rs, rt, immediate };
    } else if (mnemonic === "beq") {
      need(3);
      const rs = parseRegister(operands[0], line);
      const rt = parseRegister(operands[1], line);
      const target = labels.get(operands[2]);
      if (target === undefined) throw new Error(`LÃ­nea ${line}: no se encontrÃ³ la etiqueta Â«${operands[2]}Â».`);
      const delta = (u32(target) - u32(pc + 4)) | 0;
      if (delta % 4 !== 0) throw new Error(`LÃ­nea ${line}: el destino de rama debe estar alineado a 4 bytes.`);
      const offset = delta / 4;
      if (offset < -32768 || offset > 32767) throw new Error(`LÃ­nea ${line}: el destino de rama estÃ¡ fuera de alcance.`);
      encoding = ((4 << 26) | (rs << 21) | (rt << 16) | (offset & 0xffff)) >>> 0;
      detail = { ...detail, rs, rt, immediate: offset & 0xffff, target };
    } else if (mnemonic === "j") {
      need(1);
      const target = labels.get(operands[0]);
      if (target === undefined) throw new Error(`LÃ­nea ${line}: no se encontrÃ³ la etiqueta Â«${operands[0]}Â».`);
      if ((target & 3) !== 0 || (target >>> 28) !== (u32(pc + 4) >>> 28)) throw new Error(`LÃ­nea ${line}: el destino de j no es vÃ¡lido para esta regiÃ³n MIPS32.`);
      const index = (target >>> 2) & 0x03ffffff;
      encoding = ((2 << 26) | index) >>> 0;
      detail = { ...detail, index, target };
    } else {
      throw new Error(`LÃ­nea ${line}: instrucciÃ³n Â«${mnemonicRaw}Â» no admitida.`);
    }
    return { address: pc, encoding, ...detail, text };
  });

  const byAddress = new Map(assembled.map((instruction) => [u32(instruction.address), instruction]));
  return { instructions: assembled, byAddress, startAddress: u32(startAddress), endAddress: u32(startAddress + assembled.length * 4) };
}

export function parseInitialState(pcText, registerText, memoryText) {
  const pc = u32(parseNumber(pcText));
  if ((pc & 3) !== 0) throw new Error("El PC inicial debe estar alineado a 4 bytes.");
  const registers = Array(32).fill(0);
  String(registerText || "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) return;
    const match = line.match(/^([^=\s]+)\s*=\s*(.+)$/);
    if (!match) throw new Error(`Registro, lÃ­nea ${index + 1}: usa $t0 = 5.`);
    const register = parseRegister(match[1], index + 1);
    if (register === 0) throw new Error(`Registro, lÃ­nea ${index + 1}: $zero siempre vale 0 y no se puede modificar.`);
    try {
      registers[register] = u32(parseNumber(match[2]));
    } catch (error) {
      throw new Error(`Registro, lÃ­nea ${index + 1}: ${error.message}`);
    }
  });
  const memory = {};
  String(memoryText || "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) return;
    const match = line.match(/^([^=\s]+)\s*=\s*(.+)$/);
    if (!match) throw new Error(`Memoria, lÃ­nea ${index + 1}: usa 0x10010000 = 12.`);
    let address;
    let value;
    try {
      address = u32(parseNumber(match[1]));
      value = u32(parseNumber(match[2]));
    } catch (error) {
      throw new Error(`Memoria, lÃ­nea ${index + 1}: ${error.message}`);
    }
    if ((address & 3) !== 0) throw new Error(`Memoria, lÃ­nea ${index + 1}: la direcciÃ³n debe estar alineada a 4 bytes.`);
    memory[address] = value;
  });
  return { pc, registers, memory };
}

export function initialRuntime(initial) {
  return { pc: u32(initial.pc), registers: [...initial.registers], memory: { ...initial.memory }, cycles: 0 };
}

function portKey(nodeIdValue, port) { return `${nodeIdValue}.${port}`; }

function resolveWidth(node, port, moduleDefinitions = []) { return widthOf(node, port, moduleDefinitions); }

function sign16(value) { return ((value & 0xffff) << 16) >> 16; }

function controlSignals(opcode) {
  if (opcode == null) return null;
  const base = { regDst: 0, aluSrc: 0, memToReg: 0, regWrite: 0, memRead: 0, memWrite: 0, branch: 0, jump: 0, aluOp: 0 };
  if (opcode === 0) return { ...base, regDst: 1, regWrite: 1, aluOp: 2 };
  if (opcode === 35) return { ...base, aluSrc: 1, memToReg: 1, regWrite: 1, memRead: 1 };
  if (opcode === 43) return { ...base, aluSrc: 1, memWrite: 1 };
  if (opcode === 4) return { ...base, branch: 1, aluOp: 1 };
  if (opcode === 8) return { ...base, aluSrc: 1, regWrite: 1 };
  if (opcode === 2) return { ...base, jump: 1 };
  return null;
}

function aluOperation(aluOp, funct) {
  if (aluOp === 0) return 0;
  if (aluOp === 1) return 1;
  if (aluOp === 2) {
    const operations = { 32: 0, 34: 1, 36: 2, 37: 3, 42: 4 };
    return operations[funct] ?? null;
  }
  return null;
}

function inputDependenciesForOutput(node, outputId, moduleDefinitions = [], moduleStack = []) {
  if (node.type === "pc" || node.type === "constant" || node.type === "moduleInput") return [];
  if (node.type === "instructionMemory") return ["address"];
  if (node.type === "registerFile") {
    if (outputId === "readData1") return ["readRs"];
    if (outputId === "readData2") return ["readRt"];
    return [];
  }
  if (node.type === "dataMemory") return outputId === "readData" ? ["address", "memRead"] : [];
  if (node.type === "module") {
    const definition = findModuleDefinition(moduleDefinitions, node.config?.definitionId);
    const demand = traceModuleOutputs(definition, moduleDefinitions, [outputId], moduleStack);
    if (demand.error) return demand;
    return [...demand.requiredInputs];
  }
  return (getPortSpecs(node, moduleDefinitions)?.inputs || []).map((port) => port.id);
}

function requiredDependencyInputs(node, moduleDefinitions = []) {
  if (node.type === "pc") return [];
  if (node.type === "registerFile") return ["readRs", "readRt"];
  if (node.type === "dataMemory") return ["address", "memRead"];
  return (getPortSpecs(node, moduleDefinitions)?.inputs || []).map((port) => port.id);
}

function isSequentialBoundaryInput(node, portId) {
  if (node.type === "pc") return portId === "next";
  if (node.type === "registerFile") return ["writeRegister", "writeData", "regWrite"].includes(portId);
  if (node.type === "dataMemory") return ["writeData", "memWrite"].includes(portId);
  return false;
}

function evaluateNode(node, input, context) {
  const out = {};
  const emit = (port, value) => { out[port] = value === undefined || value === null ? null : u32(value); };
  switch (node.type) {
    case "pc": emit("value", context.runtime.pc); break;
    case "instructionMemory": {
      const address = input("address");
      const instruction = address == null ? null : context.program.byAddress.get(u32(address));
      emit("instruction", instruction?.encoding ?? null);
      break;
    }
    case "fields": {
      const instruction = input("instruction");
      if (instruction == null) return Object.fromEntries(PORTS.fields.outputs.map((port) => [port.id, null]));
      const word = u32(instruction);
      emit("opcode", word >>> 26); emit("rs", (word >>> 21) & 31); emit("rt", (word >>> 16) & 31);
      emit("rd", (word >>> 11) & 31); emit("immediate", word & 0xffff); emit("funct", word & 63); emit("jumpIndex", word & 0x03ffffff);
      break;
    }
    case "registerFile": {
      const rs = input("readRs"); const rt = input("readRt");
      emit("readData1", rs == null ? null : context.runtime.registers[rs & 31]);
      emit("readData2", rt == null ? null : context.runtime.registers[rt & 31]);
      break;
    }
    case "control": {
      const controls = controlSignals(input("opcode"));
      if (controls) Object.assign(out, controls);
      else for (const port of PORTS.control.outputs) out[port.id] = null;
      break;
    }
    case "aluControl": emit("operation", aluOperation(input("aluOp"), input("funct"))); break;
    case "mux2": {
      const select = input("select");
      const value = select === 0 ? input("a") : select === 1 ? input("b") : null;
      emit("value", value);
      break;
    }
    case "adder": {
      const a = input("a"); const b = input("b");
      emit("sum", a == null || b == null ? null : u32(a + b));
      break;
    }
    case "signExtend": { const value = input("value"); emit("extended", value == null ? null : u32(sign16(value))); break; }
    case "shiftLeft2": { const value = input("value"); emit("shifted", value == null ? null : u32(value << 2)); break; }
    case "alu": {
      const a = input("a"); const b = input("b"); const operation = input("operation");
      let result = null;
      if (a != null && b != null && operation != null) {
        if (operation === 0) result = u32(a + b);
        if (operation === 1) result = u32(a - b);
        if (operation === 2) result = a & b;
        if (operation === 3) result = a | b;
        if (operation === 4) result = (a | 0) < (b | 0) ? 1 : 0;
      }
      emit("result", result); emit("zero", result == null ? null : result === 0 ? 1 : 0);
      break;
    }
    case "branchAnd": {
      const branch = input("branch"); const zero = input("zero");
      emit("taken", branch == null || zero == null ? null : (branch === 1 && zero === 1 ? 1 : 0));
      break;
    }
    case "jumpTarget": {
      const index = input("index"); const pc4 = input("pcPlus4");
      emit("target", index == null || pc4 == null ? null : (((pc4 & 0xf0000000) | ((index & 0x03ffffff) << 2)) >>> 0));
      break;
    }
    case "dataMemory": {
      const address = input("address"); const read = input("memRead");
      if (read === 0) emit("readData", 0);
      else if (read === 1 && address != null) emit("readData", context.runtime.memory[u32(address)] ?? 0);
      else emit("readData", null);
      break;
    }
    case "constant": emit("value", node.config.value); break;
    case "logicGate": {
      const operation = normalizedOperation(node);
      const a = input("a"); const b = input("b");
      if (a == null || (operation !== "NOT" && b == null)) {
        emit("value", null);
        break;
      }
      const result = {
        AND: () => a & b,
        OR: () => a | b,
        NOT: () => a === 0 ? 1 : 0,
        NAND: () => (a & b) === 0 ? 1 : 0,
        NOR: () => (a | b) === 0 ? 1 : 0,
        XOR: () => a ^ b,
        XNOR: () => (a ^ b) === 0 ? 1 : 0,
      }[operation]?.();
      emit("value", result);
      break;
    }
    case "busSplitter": {
      const value = input("value");
      const layout = segmentLayout(node);
      for (const segment of layout.segments) {
        const modulus = 2 ** segment.width;
        emit(segment.id, value == null ? null : Math.floor(u32(value) / (2 ** segment.offset)) % modulus);
      }
      break;
    }
    case "busJoiner": {
      const layout = segmentLayout(node);
      let value = 0;
      let complete = true;
      for (const segment of layout.segments) {
        const part = input(segment.id);
        if (part == null) {
          complete = false;
          break;
        }
        value += u32(part) * (2 ** segment.offset);
      }
      emit("value", complete ? value : null);
      break;
    }
    case "moduleInput": emit("value", context.moduleInputs?.[node.config?.portId] ?? null); break;
    case "moduleOutput": break;
    case "module": {
      const definition = findModuleDefinition(context.moduleDefinitions, node.config?.definitionId);
      const specs = getPortSpecs(node, context.moduleDefinitions);
      const externalInputs = Object.fromEntries(specs.inputs.map((port) => [port.id, input(port.id)]));
      const requiredOutputs = context.requiredModuleOutputs?.get(node.id) || new Set();
      if (requiredOutputs.size === 0) {
        for (const port of specs.outputs) emit(port.id, null);
        break;
      }
      const evaluated = evaluateModuleDefinition(definition, externalInputs, context, [...requiredOutputs]);
      if (evaluated.error) {
        context.evaluationError = evaluated.error;
        for (const port of specs.outputs) emit(port.id, null);
      } else {
        context.moduleSignals[node.id] = evaluated.signals;
        Object.assign(out, evaluated.outputs);
      }
      break;
    }
    default: return out;
  }
  return out;
}

function formatAddress(address) { return `0x${u32(address).toString(16).padStart(8, "0")}`; }

function validatePortList(ports, label) {
  if (!Array.isArray(ports)) return `${label}: define una lista de puertos.`;
  const ids = new Set();
  for (const port of ports) {
    if (!isSafeSignalId(port?.id)) return `${label}: el identificador Â«${port?.id ?? ""}Â» no es vÃ¡lido o estÃ¡ reservado.`;
    if (ids.has(port.id)) return `${label}: el puerto Â«${port.id}Â» estÃ¡ repetido.`;
    ids.add(port.id);
    const width = Number(port.width);
    if (!Number.isInteger(width) || width < 1 || width > 32) return `${label}.${port.id}: el ancho debe ser un entero entre 1 y 32 bits.`;
  }
  return null;
}

function validateModuleInterface(definition) {
  if (!definition?.id || typeof definition.id !== "string") return "La definiciÃ³n del mÃ³dulo necesita un identificador.";
  if (!definition.name || typeof definition.name !== "string") return `El mÃ³dulo ${definition.id} necesita un nombre.`;
  const inputError = validatePortList(definition.inputs, `Entradas del mÃ³dulo ${definition.name}`);
  if (inputError) return inputError;
  const outputError = validatePortList(definition.outputs, `Salidas del mÃ³dulo ${definition.name}`);
  if (outputError) return outputError;
  if (definition.outputs.length === 0) return `Salidas del mÃ³dulo ${definition.name}: define al menos una salida vÃ¡lida.`;
  const inputIds = new Set(definition.inputs.map((port) => port.id));
  const ambiguous = definition.outputs.find((port) => inputIds.has(port.id));
  return ambiguous ? `El identificador Â«${ambiguous.id}Â» no puede repetirse entre una entrada y una salida del mÃ³dulo.` : null;
}

function validateNodeConfiguration(node, moduleDefinitions, ownerDefinition) {
  if (["mux2", "constant"].includes(node.type)) {
    const width = Number(node.config?.width ?? 32);
    if (!Number.isInteger(width) || width < 1 || width > 32) return `${node.name}: el ancho configurado debe ser un entero entre 1 y 32 bits.`;
  }
  if (node.type === "logicGate" && !GATE_OPERATIONS.has(normalizedOperation(node))) {
    return `${node.name}: operaciÃ³n desconocida. Usa AND, OR, NOT, NAND, NOR, XOR o XNOR.`;
  }
  if (node.type === "busSplitter" || node.type === "busJoiner") {
    return segmentLayout(node).error || null;
  }
  if (node.type === "module") {
    const definition = findModuleDefinition(moduleDefinitions, node.config?.definitionId);
    if (!definition) return `${node.name}: no se encuentra la definiciÃ³n Â«${node.config?.definitionId || "(vacÃ­a)"}Â».`;
    return validateModuleInterface(definition);
  }
  if (node.type === "moduleInput" || node.type === "moduleOutput") {
    if (!ownerDefinition) return `${node.name}: los puertos de frontera solo pueden usarse dentro de una definiciÃ³n de mÃ³dulo.`;
    const isInput = node.type === "moduleInput";
    const ports = isInput ? ownerDefinition.inputs : ownerDefinition.outputs;
    const direction = isInput ? "entrada" : "salida";
    const declared = ports.find((port) => port.id === node.config?.portId);
    if (!declared) return `${node.name}: Â«${node.config?.portId || "(vacÃ­o)"}Â» no estÃ¡ declarada como ${direction} del mÃ³dulo.`;
    if (Number(node.config?.width) !== Number(declared.width)) {
      return `${node.name}: el ancho (${node.config?.width ?? "sin definir"}) no coincide con los ${declared.width} bits de Â«${declared.label || declared.id}Â».`;
    }
  }
  return null;
}

function validateGraph(graph, moduleDefinitions = graph?.modules || [], options = {}) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.wires)) {
    return "El circuito no tiene una lista vÃ¡lida de bloques y conexiones.";
  }
  const definitions = moduleList(moduleDefinitions);
  const definitionIds = new Set();
  for (const definition of definitions) {
    if (!definition?.id || definitionIds.has(definition.id)) return "Las definiciones de mÃ³dulos deben tener identificadores Ãºnicos.";
    definitionIds.add(definition.id);
  }
  const byId = new Map();
  for (const node of graph.nodes) {
    if (!node?.id || typeof node.id !== "string") return "Hay un bloque sin identificador vÃ¡lido.";
    if (byId.has(node.id)) return `Hay mÃ¡s de un bloque con el identificador Â«${node.id}Â».`;
    const configError = validateNodeConfiguration(node, definitions, options.moduleDefinition);
    if (configError) return configError;
    if (!getPortSpecs(node, definitions)) return `El bloque Â«${node.name || node.id}Â» tiene un tipo o configuraciÃ³n de puertos desconocida.`;
    byId.set(node.id, node);
    const specs = getPortSpecs(node, definitions);
    for (const [direction, ports] of [["entrada", specs.inputs], ["salida", specs.outputs]]) {
      if (!Array.isArray(ports)) return `${node.name || node.id}: lista de ${direction} no vÃ¡lida.`;
      const ids = new Set();
      for (const port of ports) {
        if (!port?.id || typeof port.id !== "string") return `${node.name || node.id}: hay un puerto de ${direction} sin identificador.`;
        if (ids.has(port.id)) return `${node.name || node.id}: el puerto de ${direction} Â«${port.id}Â» estÃ¡ repetido.`;
        ids.add(port.id);
        const width = resolveWidth(node, port.id, definitions);
        if (!Number.isInteger(width) || width < 1 || width > 32) return `${node.name || node.id}.${port.label || port.id}: ancho de seÃ±al no vÃ¡lido.`;
      }
    }
  }

  const incoming = new Map();
  const wireIds = new Set();
  for (const wire of graph.wires) {
    if (!wire?.id || typeof wire.id !== "string") return "Hay una conexiÃ³n sin identificador vÃ¡lido.";
    if (wireIds.has(wire.id)) return `Hay mÃ¡s de una conexiÃ³n con el identificador Â«${wire.id}Â».`;
    wireIds.add(wire.id);
    const source = byId.get(wire.from);
    const target = byId.get(wire.to);
    if (!source || !target) return `La conexiÃ³n ${wire.id} apunta a un bloque que ya no existe.`;
    const output = getPortSpecs(source, definitions).outputs.find((port) => port.id === wire.fromPort);
    const input = getPortSpecs(target, definitions).inputs.find((port) => port.id === wire.toPort);
    if (!output) return `La conexiÃ³n ${wire.id} usa una salida desconocida en ${source.name}.`;
    if (!input) return `La conexiÃ³n ${wire.id} usa una entrada desconocida en ${target.name}.`;
    const outWidth = resolveWidth(source, wire.fromPort, definitions);
    const inWidth = resolveWidth(target, wire.toPort, definitions);
    if (!Number.isInteger(outWidth) || outWidth < 1 || outWidth > 32) return `${source.name}.${output.label} tiene un ancho de seÃ±al no vÃ¡lido.`;
    if (!Number.isInteger(inWidth) || inWidth < 1 || inWidth > 32) return `${target.name}.${input.label} tiene un ancho de seÃ±al no vÃ¡lido.`;
    if (outWidth !== inWidth) {
      return `ConexiÃ³n invÃ¡lida: ${source.name}.${output.label} (${outWidth} bits) no coincide con ${target.name}.${input.label} (${inWidth} bits).`;
    }
    const key = portKey(target.id, wire.toPort);
    if (incoming.has(key)) return `La entrada ${target.name}.${input.label} recibe mÃ¡s de una seÃ±al.`;
    incoming.set(key, wire);
  }
  return { byId, incoming };
}

function addDemandValue(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

function traceModuleOutputs(definition, definitions, requestedOutputIds, moduleStack = []) {
  if (!definition?.id) return { error: "La definiciÃ³n de mÃ³dulo no tiene identificador." };
  if (moduleStack.includes(definition.id)) {
    return { error: `Dependencia circular entre mÃ³dulos: ${[...moduleStack, definition.id].join(" â†’ ")}.` };
  }
  if (!Array.isArray(definition.nodes) || !Array.isArray(definition.wires)) {
    return { error: `El mÃ³dulo ${definition.name || definition.id} necesita listas de componentes y conexiones.` };
  }
  const path = [...moduleStack, definition.id];
  const byId = new Map(definition.nodes.map((node) => [node.id, node]));
  const incoming = new Map(definition.wires.map((wire) => [portKey(wire.to, wire.toPort), wire]));
  const demand = {
    requiredInputs: new Set(),
    nodeInputs: new Map(),
    nodeOutputs: new Map(),
    childOutputs: new Map(),
  };
  const visited = new Set();
  const visiting = new Set();

  function traceInput(nodeIdValue, inputId) {
    addDemandValue(demand.nodeInputs, nodeIdValue, inputId);
    const wire = incoming.get(portKey(nodeIdValue, inputId));
    if (!wire) return { error: `MÃ³dulo ${definition.name}: falta conectar la entrada Â«${inputId}Â» de ${byId.get(nodeIdValue)?.name || nodeIdValue}.` };
    return traceOutput(wire.from, wire.fromPort);
  }

  function traceOutput(nodeIdValue, outputId) {
    const key = portKey(nodeIdValue, outputId);
    if (visiting.has(key)) return { error: `MÃ³dulo ${definition.name}: hay un ciclo combinacional en la seÃ±al ${key}.` };
    if (visited.has(key)) return null;
    const node = byId.get(nodeIdValue);
    if (!node) return { error: `MÃ³dulo ${definition.name}: la seÃ±al ${key} parte de un bloque inexistente.` };
    const specs = getPortSpecs(node, definitions);
    if (!specs?.outputs.some((port) => port.id === outputId)) {
      return { error: `MÃ³dulo ${definition.name}: ${node.name || node.id} no tiene una salida Â«${outputId}Â».` };
    }
    visiting.add(key);
    addDemandValue(demand.nodeOutputs, nodeIdValue, outputId);

    if (node.type === "moduleInput") {
      demand.requiredInputs.add(node.config.portId);
    } else if (node.type === "module") {
      const child = findModuleDefinition(definitions, node.config?.definitionId);
      const childDemand = traceModuleOutputs(child, definitions, [outputId], path);
      if (childDemand.error) return childDemand;
      addDemandValue(demand.childOutputs, node.id, outputId);
      for (const childInputId of childDemand.requiredInputs) {
        const error = traceInput(node.id, childInputId);
        if (error) return error;
      }
    } else if (node.type !== "constant") {
      const inputPorts = getPortSpecs(node, definitions)?.inputs || [];
      for (const port of inputPorts) {
        const error = traceInput(node.id, port.id);
        if (error) return error;
      }
    }

    visiting.delete(key);
    visited.add(key);
    return null;
  }

  for (const outputId of requestedOutputIds) {
    const port = definition.outputs?.find((item) => item.id === outputId);
    if (!port) return { error: `MÃ³dulo ${definition.name}: salida desconocida Â«${outputId}Â».` };
    const boundaries = definition.nodes.filter((node) => node.type === "moduleOutput" && node.config?.portId === outputId);
    if (boundaries.length !== 1) return { error: `MÃ³dulo ${definition.name}: debe existir exactamente un puerto de frontera para la salida Â«${port.label || port.id}Â».` };
    const error = traceInput(boundaries[0].id, "value");
    if (error) return error;
  }
  return demand;
}

function dependencyOrder(nodeIds, byId, incoming, moduleDefinitions) {
  const nodeSet = new Set(nodeIds);
  const indegree = new Map(nodeIds.map((id) => [id, 0]));
  const outgoing = new Map(nodeIds.map((id) => [id, []]));
  for (const targetId of nodeIds) {
    const target = byId.get(targetId);
    let inputIds;
    if (target.type === "module") {
      inputIds = new Set();
      const definition = findModuleDefinition(moduleDefinitions, target.config?.definitionId);
      for (const wire of incoming.values()) {
        if (wire.from !== targetId || !nodeSet.has(wire.to)) continue;
        const demand = traceModuleOutputs(definition, moduleDefinitions, [wire.fromPort]);
        if (demand.error) return { error: demand.error };
        for (const inputId of demand.requiredInputs) inputIds.add(inputId);
      }
    } else {
      inputIds = requiredDependencyInputs(target, moduleDefinitions);
    }
    for (const inputId of inputIds) {
      const wire = incoming.get(portKey(targetId, inputId));
      if (!wire || !nodeSet.has(wire.from)) continue;
      outgoing.get(wire.from).push(targetId);
      indegree.set(targetId, indegree.get(targetId) + 1);
    }
  }
  const ready = nodeIds.filter((id) => indegree.get(id) === 0);
  const order = [];
  while (ready.length) {
    const id = ready.shift();
    order.push(id);
    for (const next of outgoing.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  return order.length === nodeSet.size
    ? { order }
    : { error: "Hay un ciclo de seÃ±ales combinacionales. Revisa las conexiones del circuito." };
}

function prepareModuleDefinition(definition, definitions, moduleStack = []) {
  if (!definition?.id) return { error: "La definiciÃ³n de mÃ³dulo no tiene identificador." };
  if (moduleStack.includes(definition.id)) {
    return { error: `Dependencia circular entre mÃ³dulos: ${[...moduleStack, definition.id].join(" â†’ ")}.` };
  }
  const interfaceError = validateModuleInterface(definition);
  if (interfaceError) return { error: interfaceError };
  if (!Array.isArray(definition.nodes) || !Array.isArray(definition.wires)) {
    return { error: `El mÃ³dulo ${definition.name} necesita listas de componentes y conexiones.` };
  }
  const combinationalOnly = new Set(["pc", "instructionMemory", "registerFile", "dataMemory"]);
  for (const node of definition.nodes) {
    if (combinationalOnly.has(node?.type)) {
      return { error: `${node.name || node.type}: los mÃ³dulos reutilizables deben ser combinacionales y no pueden contener estado o memoria.` };
    }
  }

  const structure = validateGraph(
    { nodes: definition.nodes, wires: definition.wires },
    definitions,
    { moduleDefinition: definition },
  );
  if (typeof structure === "string") return { error: structure };

  const inputBoundaries = new Map();
  const outputBoundaries = new Map();
  for (const node of definition.nodes) {
    if (node.type === "moduleInput") {
      const portId = node.config.portId;
      inputBoundaries.set(portId, [...(inputBoundaries.get(portId) || []), node]);
    } else if (node.type === "moduleOutput") {
      const portId = node.config.portId;
      outputBoundaries.set(portId, [...(outputBoundaries.get(portId) || []), node]);
    }
    if (node.type === "module") {
      const child = findModuleDefinition(definitions, node.config?.definitionId);
      const childValidation = prepareModuleDefinition(child, definitions, [...moduleStack, definition.id]);
      if (childValidation.error) return { error: childValidation.error };
    }
    for (const port of getPortSpecs(node, definitions).inputs) {
      if (!structure.incoming.has(portKey(node.id, port.id))) {
        return { error: `MÃ³dulo ${definition.name}: falta conectar ${node.name}.${port.label}.` };
      }
    }
  }

  for (const port of definition.inputs) {
    if ((inputBoundaries.get(port.id) || []).length !== 1) {
      return { error: `MÃ³dulo ${definition.name}: debe existir exactamente un puerto de frontera para la entrada Â«${port.label || port.id}Â».` };
    }
  }
  for (const port of definition.outputs) {
    if ((outputBoundaries.get(port.id) || []).length !== 1) {
      return { error: `MÃ³dulo ${definition.name}: debe existir exactamente un puerto de frontera para la salida Â«${port.label || port.id}Â».` };
    }
  }

  const ids = definition.nodes.map((node) => node.id);
  const sorted = dependencyOrder(ids, structure.byId, structure.incoming, definitions);
  if (sorted.error) return { error: `MÃ³dulo ${definition.name}: ${sorted.error}` };
  return {
    definition,
    byId: structure.byId,
    incoming: structure.incoming,
    order: sorted.order,
    inputBoundaries,
    outputBoundaries,
  };
}

export function validateModuleDefinition(definition, definitions = []) {
  const moduleDefinitions = moduleList(definitions).filter((item) => item?.id !== definition?.id);
  if (definition) moduleDefinitions.push(definition);
  const ids = new Set();
  for (const item of moduleDefinitions) {
    if (!item?.id || ids.has(item.id)) return { valid: false, error: "Las definiciones de mÃ³dulos deben tener identificadores Ãºnicos." };
    ids.add(item.id);
  }
  const prepared = prepareModuleDefinition(definition, moduleDefinitions, []);
  return prepared.error ? { valid: false, error: prepared.error } : { valid: true };
}

function evaluateModuleDefinition(definition, externalInputs, context, requestedOutputIds = definition.outputs.map((port) => port.id)) {
  const prepared = prepareModuleDefinition(definition, context.moduleDefinitions, context.moduleStack || []);
  if (prepared.error) return { error: prepared.error };

  const demand = traceModuleOutputs(definition, context.moduleDefinitions, requestedOutputIds, context.moduleStack || []);
  if (demand.error) return { error: demand.error };

  const values = new Map();
  const nodeSignals = {};
  const moduleStack = [...(context.moduleStack || []), definition.id];
  const moduleContext = {
    ...context,
    moduleInputs: externalInputs,
    moduleStack,
    requiredModuleOutputs: demand.childOutputs,
    moduleSignals: Object.create(null),
    evaluationError: null,
  };
  for (const id of prepared.order) {
    const node = prepared.byId.get(id);
    const specs = getPortSpecs(node, context.moduleDefinitions);
    const inputs = {};
    for (const port of specs.inputs) {
      const wire = prepared.incoming.get(portKey(id, port.id));
      inputs[port.id] = wire ? values.get(portKey(wire.from, wire.fromPort)) ?? null : null;
    }
    const outputs = Object.fromEntries(specs.outputs.map((port) => [port.id, null]));
    const demandedOutputs = demand.nodeOutputs.get(id);
    if (demandedOutputs?.size) {
      Object.assign(outputs, evaluateNode(node, (port) => inputs[port], moduleContext));
    }
    if (moduleContext.evaluationError) return { error: moduleContext.evaluationError };
    for (const [port, value] of Object.entries(outputs)) values.set(portKey(id, port), value);
    nodeSignals[id] = {
      inputs,
      outputs,
      ...(moduleContext.moduleSignals[id] ? { moduleSignals: moduleContext.moduleSignals[id] } : {}),
    };
  }

  for (const id of prepared.order) {
    const node = prepared.byId.get(id);
    for (const port of getPortSpecs(node, context.moduleDefinitions).inputs) {
      const wire = prepared.incoming.get(portKey(id, port.id));
      if (wire) nodeSignals[id].inputs[port.id] = values.get(portKey(wire.from, wire.fromPort)) ?? null;
    }
  }

  for (const id of prepared.order) {
    const node = prepared.byId.get(id);
    const specs = getPortSpecs(node, context.moduleDefinitions);
    const demandedInputs = demand.nodeInputs.get(id) || new Set();
    const demandedOutputs = demand.nodeOutputs.get(id) || new Set();
    for (const port of specs.inputs) {
      if (!demandedInputs.has(port.id)) continue;
      if (nodeSignals[id].inputs[port.id] == null) return { error: `MÃ³dulo ${definition.name}: no llega seÃ±al a ${node.name}.${port.label}.` };
    }
    for (const port of specs.outputs) {
      if (!demandedOutputs.has(port.id)) continue;
      const value = nodeSignals[id].outputs[port.id];
      if (value == null) return { error: `MÃ³dulo ${definition.name}: ${node.name}.${port.label} no produce una seÃ±al vÃ¡lida.` };
      const width = resolveWidth(node, port.id, context.moduleDefinitions);
      const maxValue = width === 32 ? 0xffffffff : (2 ** width) - 1;
      if (!Number.isInteger(value) || value < 0 || value > maxValue) {
        return { error: `MÃ³dulo ${definition.name}: ${node.name}.${port.label} excede los ${width} bits.` };
      }
    }
  }

  const outputs = {};
  for (const port of definition.outputs) {
    const boundary = prepared.outputBoundaries.get(port.id)[0];
    outputs[port.id] = requestedOutputIds.includes(port.id) ? nodeSignals[boundary.id].inputs.value : null;
  }
  const wireValues = {};
  const activeWires = new Set();
  for (const wire of definition.wires) {
    const value = values.get(portKey(wire.from, wire.fromPort));
    if (value !== undefined && value !== null) {
      wireValues[wire.id] = value;
      activeWires.add(wire.id);
    }
  }
  return { outputs, signals: { nodeSignals, wireValues, activeWires } };
}

export function stepCircuit(graph, program, runtime) {
  if (!program?.instructions?.length) return { error: "Carga un programa ensamblador antes de iniciar la simulaciÃ³n." };
  if (!Array.isArray(program.instructions) || !(program.byAddress instanceof Map)) {
    return { error: "El programa ensamblado no tiene una tabla de instrucciones vÃ¡lida." };
  }
  const moduleDefinitions = moduleList(graph?.modules);
  const validation = validateGraph(graph, moduleDefinitions);
  if (typeof validation === "string") return { error: validation };
  const { byId, incoming } = validation;

  if (!runtime || !Number.isFinite(runtime.pc) || !Number.isInteger(runtime.cycles)
    || !Array.isArray(runtime.registers) || runtime.registers.length !== 32
    || !runtime.memory || typeof runtime.memory !== "object") {
    return { error: "El estado inicial del simulador estÃ¡ incompleto o no es vÃ¡lido." };
  }

  const roles = graph.roles || {};
  const requiredRoles = {
    pc: ["pc", "contador de programa"],
    instructionMemory: ["instructionMemory", "memoria de instrucciones"],
    registerFile: ["registerFile", "banco de registros"],
    dataMemory: ["dataMemory", "memoria de datos"],
  };
  for (const [role, [type, label]] of Object.entries(requiredRoles)) {
    const node = byId.get(roles[role]);
    if (!node) return { error: `Falta el bloque principal Â«${label}Â».` };
    if (node.type !== type) return { error: `El bloque asignado como Â«${label}Â» no es del tipo correcto.` };
  }

  const sinkKeys = [
    portKey(roles.pc, "next"), portKey(roles.registerFile, "writeRegister"), portKey(roles.registerFile, "writeData"), portKey(roles.registerFile, "regWrite"),
    portKey(roles.dataMemory, "address"), portKey(roles.dataMemory, "writeData"), portKey(roles.dataMemory, "memWrite"),
  ];
  const active = new Set([roles.pc, roles.registerFile, roles.dataMemory]);
  const activeModuleInputs = new Map();
  const queue = [];
  for (const key of sinkKeys) {
    const wire = incoming.get(key);
    if (wire) queue.push({ nodeId: wire.from, outputId: wire.fromPort });
  }
  const visitedOutputs = new Set();
  while (queue.length) {
    const { nodeId: id, outputId } = queue.pop();
    const outputKey = portKey(id, outputId);
    if (visitedOutputs.has(outputKey)) continue;
    visitedOutputs.add(outputKey);
    const node = byId.get(id);
    if (!node) continue;
    active.add(id);
    let inputIds;
    if (node.type === "module") {
      const definition = findModuleDefinition(moduleDefinitions, node.config?.definitionId);
      const demand = traceModuleOutputs(definition, moduleDefinitions, [outputId]);
      if (demand.error) return { error: demand.error };
      inputIds = demand.requiredInputs;
      for (const inputId of inputIds) addDemandValue(activeModuleInputs, id, inputId);
    } else {
      inputIds = requiredDependencyInputs(node, moduleDefinitions);
    }
    for (const inputId of inputIds) {
      const wire = incoming.get(portKey(id, inputId));
      if (wire) queue.push({ nodeId: wire.from, outputId: wire.fromPort });
    }
  }

  const requiredModuleOutputs = new Map();
  for (const wire of incoming.values()) {
    if (active.has(wire.from) && active.has(wire.to) && byId.get(wire.from)?.type === "module") {
      addDemandValue(requiredModuleOutputs, wire.from, wire.fromPort);
    }
  }

  for (const id of active) {
    const node = byId.get(id);
    for (const port of getPortSpecs(node, moduleDefinitions)?.inputs || []) {
      if (!incoming.has(portKey(id, port.id))) return { error: `Falta una conexiÃ³n en ${node.name}.${port.label}.` };
    }
  }
  const sorted = dependencyOrder([...active], byId, incoming, moduleDefinitions);
  if (sorted.error) return { error: sorted.error };
  const { order } = sorted;

  const values = new Map();
  const nodeSignals = {};
  const context = {
    program,
    runtime,
    moduleDefinitions,
    moduleStack: [],
    requiredModuleOutputs,
    moduleSignals: Object.create(null),
    evaluationError: null,
  };
  for (const id of order) {
    const node = byId.get(id);
    const inputs = {};
    for (const port of getPortSpecs(node, moduleDefinitions)?.inputs || []) {
      const wire = incoming.get(portKey(id, port.id));
      inputs[port.id] = wire ? values.get(portKey(wire.from, wire.fromPort)) ?? null : null;
    }
    const outputs = evaluateNode(node, (port) => inputs[port], context);
    if (context.evaluationError) return { error: context.evaluationError };
    for (const [port, value] of Object.entries(outputs)) values.set(portKey(id, port), value);
    nodeSignals[id] = {
      inputs,
      outputs,
      ...(context.moduleSignals[id] ? { moduleSignals: context.moduleSignals[id] } : {}),
    };
  }

  // Fill late sequential inputs after every combinational source has settled.
  // These ports feed state updates; they must not become combinational graph
  // dependencies (especially PC.next, which would create a false PC cycle).
  for (const id of order) {
    const node = byId.get(id);
    for (const port of getPortSpecs(node, moduleDefinitions).inputs) {
      const wire = incoming.get(portKey(id, port.id));
      if (!wire) continue;
      nodeSignals[id].inputs[port.id] = values.get(portKey(wire.from, wire.fromPort)) ?? null;
    }
  }

  const fetchedAddress = nodeSignals[roles.instructionMemory]?.inputs?.address;
  const fetchedInstructionWord = nodeSignals[roles.instructionMemory]?.outputs?.instruction;
  if (fetchedAddress == null) return { error: "La memoria de instrucciones no recibe una seÃ±al de direcciÃ³n." };
  if (fetchedInstructionWord == null) return { done: true, reason: `La memoria de instrucciones no contiene cÃ³digo en ${formatAddress(fetchedAddress)}.` };
  const currentInstruction = program.byAddress.get(u32(fetchedAddress));
  if (!currentInstruction) return { error: `La palabra de ${formatAddress(fetchedAddress)} no corresponde a una instrucciÃ³n del programa cargado.` };

  // A connected port is not enough: it must carry a real value this cycle.
  // Check after detecting end-of-program so an empty fetch still stops normally.
  for (const id of order) {
    const node = byId.get(id);
    const signals = nodeSignals[id];
    const specs = getPortSpecs(node, moduleDefinitions);
    for (const port of specs.inputs) {
      if (isSequentialBoundaryInput(node, port.id)) continue;
      if (node.type === "module" && !activeModuleInputs.get(id)?.has(port.id)) continue;
      const value = signals.inputs[port.id];
      if (value == null) return { error: `No llega una seÃ±al vÃ¡lida a ${node.name}.${port.label}. Revisa la conexiÃ³n y su origen.` };
    }
    for (const port of specs.outputs) {
      if (node.type === "module" && !requiredModuleOutputs.get(id)?.has(port.id)) continue;
      const value = signals.outputs[port.id];
      if (value == null) return { error: `${node.name}.${port.label} no puede producir una seÃ±al vÃ¡lida en este ciclo.` };
      const width = resolveWidth(node, port.id, moduleDefinitions);
      const maxValue = width === 32 ? 0xffffffff : (2 ** width) - 1;
      if (!Number.isInteger(value) || value < 0 || value > maxValue) {
        return { error: `${node.name}.${port.label} produjo un valor fuera de su ancho de ${width} bits.` };
      }
    }
  }

  const sinkValue = (nodeIdValue, port) => {
    const wire = incoming.get(portKey(nodeIdValue, port));
    return wire ? values.get(portKey(wire.from, wire.fromPort)) ?? null : null;
  };
  const nextPc = sinkValue(roles.pc, "next");
  if (nextPc == null) return { error: `No llega una seÃ±al al PC.siguiente PC desde ${formatAddress(runtime.pc)}. Revisa la ruta de selecciÃ³n del siguiente PC.` };
  const regWrite = sinkValue(roles.registerFile, "regWrite");
  if (regWrite == null) return { error: "La entrada Banco de registros.RegWrite no recibe seÃ±al." };
  const memWrite = sinkValue(roles.dataMemory, "memWrite");
  if (memWrite == null) return { error: "La entrada Memoria de datos.MemWrite no recibe seÃ±al." };

  let registerWrite = null;
  const registers = [...runtime.registers];
  if (regWrite === 1) {
    const destination = sinkValue(roles.registerFile, "writeRegister");
    const value = sinkValue(roles.registerFile, "writeData");
    if (destination == null || value == null) return { error: "El banco de registros debe recibir el registro y el dato de escritura cuando RegWrite estÃ¡ activo." };
    if ((destination & 31) !== 0) {
      registers[destination & 31] = u32(value);
      registerWrite = { register: destination & 31, value: u32(value) };
    }
  }

  let memoryWrite = null;
  const memory = { ...runtime.memory };
  const memoryRead = sinkValue(roles.dataMemory, "memRead");
  const memoryAddress = sinkValue(roles.dataMemory, "address");
  if ((memWrite === 1 || memoryRead === 1) && memoryAddress != null && (memoryAddress & 3) !== 0) {
    return { error: `DirecciÃ³n desalineada ${formatAddress(memoryAddress)}: lw y sw necesitan mÃºltiplos de 4.` };
  }
  if (memWrite === 1) {
    const address = sinkValue(roles.dataMemory, "address");
    const value = sinkValue(roles.dataMemory, "writeData");
    if (address == null || value == null) return { error: "La memoria necesita direcciÃ³n y dato cuando MemWrite estÃ¡ activo." };
    memory[u32(address)] = u32(value);
    memoryWrite = { address: u32(address), value: u32(value) };
  }

  registers[0] = 0;
  const nextRuntime = { pc: u32(nextPc), registers, memory, cycles: runtime.cycles + 1 };
  const wireValues = {};
  const activeWires = new Set();
  for (const wire of graph.wires) {
    const value = values.get(portKey(wire.from, wire.fromPort));
    if (value !== undefined && value !== null) {
      wireValues[wire.id] = value;
      activeWires.add(wire.id);
    }
  }
  return {
    runtime: nextRuntime,
    nodeSignals,
    wireValues,
    activeWires,
    instruction: currentInstruction,
    pcBefore: runtime.pc,
    pcAfter: nextRuntime.pc,
    registerWrite,
    memoryWrite,
  };
}

export function signalText(value, width = 32) {
  if (value === null || value === undefined) return "sin seÃ±al";
  const numeric = u32(value);
  if (width === 1) return numeric ? "1 Â· activa" : "0 Â· inactiva";
  const hexDigits = Math.max(1, Math.ceil(width / 4));
  return `${numeric | 0} Â· 0x${numeric.toString(16).padStart(hexDigits, "0")}`;
}

export function registerName(index) {
  const names = ["$zero", "$at", "$v0", "$v1", "$a0", "$a1", "$a2", "$a3", "$t0", "$t1", "$t2", "$t3", "$t4", "$t5", "$t6", "$t7", "$s0", "$s1", "$s2", "$s3", "$s4", "$s5", "$s6", "$s7", "$t8", "$t9", "$k0", "$k1", "$gp", "$sp", "$fp", "$ra"];
  return names[index & 31];
}

export function newWire(from, fromPort, to, toPort) {
  return { id: wireId(), from, fromPort, to, toPort };
}

export function freshNode(type, count) {
  const x = 80 + (count % 4) * 300;
  const y = 80 + Math.floor(count / 4) * 260;
  const config = type === "mux2" ? { width: 32 } : type === "constant" ? { width: 32, value: 0 } : {};
  return createNode(type, x, y, { config });
}

export function wireSignal(graph, result, wire) {
  const source = graph.nodes.find((node) => node.id === wire.from);
  return { value: result?.wireValues?.[wire.id], width: source ? widthOf(source, wire.fromPort, graph?.modules || []) : 32 };
}


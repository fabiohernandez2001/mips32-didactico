import { getPortSpecs, NODE_INFO, registerName, signalText, widthOf } from "./simulator.js";

const i = (id, label, width, source) => ({ id, label, width, source });
const o = (id, label, width, calc, to = null) => ({ id, label, width, calc, to });
const e = (id, name, purpose, kind, symbolType, x, y, inputs, outputs, extra = {}) => ({
  id, name, purpose, kind, symbolType, x, y, width: 190, inputs, outputs, ...extra,
});

export const COMPONENT_INTERNALS = {
  pc: {
    purpose: "Un registro secuencial conserva la direcciÃ³n de la instrucciÃ³n actual. Al cerrar el ciclo, la entrada D recibe el siguiente PC; la salida Q muestra el estado presente.",
    width: 940, height: 420,
    elements: [e("state", "Registro PC Â· 32 bits", "Almacena el PC actual. D es el valor que se guardarÃ¡ al terminar el ciclo y Q es el valor que se usa ahora.", "storage", "pc", 380, 145,
      [i("d", "D Â· siguiente PC", 32, "in:next")],
      [o("q", "Q Â· PC actual", 32, { kind: "external", port: "value" }, "out:value")],
      { icon: "D/Q", detail: "El cambio de D a Q ocurre en el lÃ­mite del ciclo monociclo." }),
    ],
  },
  instructionMemory: {
    purpose: "La direcciÃ³n selecciona una palabra del programa cargado. La ROM entrega la instrucciÃ³n completa sin modificarla.",
    width: 940, height: 460,
    elements: [
      e("decoder", "Decodificador de direcciÃ³n", "Interpreta la direcciÃ³n byte del PC para seleccionar la palabra de instrucciÃ³n correspondiente.", "decoder", "control", 230, 165,
        [i("address", "DirecciÃ³n", 32, "in:address")],
        [o("row", "Ãndice de palabra Â· direcciÃ³n >> 2", 32, { kind: "wordIndex", input: "address" }, "rom.address")], { icon: "ADDR" }),
      e("rom", "Arreglo ROM del programa", "Contiene las instrucciones ensambladas. En esta vista se muestra la palabra que devuelve realmente el simulador.", "instructionRom", "instructionMemory", 510, 165,
        [i("address", "DirecciÃ³n seleccionada", 32, "decoder.row")],
        [o("instruction", "Palabra MIPS32", 32, { kind: "external", port: "instruction" }, "out:instruction")], { icon: "ROM", detailKind: "instruction" }),
    ],
  },
  fields: {
    purpose: "El separador interpreta la instrucciÃ³n MIPS32 en campos fijos: opcode, registros, inmediato, funciÃ³n e Ã­ndice de salto.",
    width: 940, height: 580,
    elements: [e("split", "Separador de campos MIPS32", "Cada salida se obtiene de un rango de bits de la palabra de instrucciÃ³n, sin alterar sus bits.", "fieldSplitter", "fields", 360, 90,
      [i("instruction", "InstrucciÃ³n", 32, "in:instruction")],
      [
        o("opcode", "opcode Â· [31:26]", 6, { kind: "field", field: "opcode" }, "out:opcode"),
        o("rs", "rs Â· [25:21]", 5, { kind: "field", field: "rs" }, "out:rs"),
        o("rt", "rt Â· [20:16]", 5, { kind: "field", field: "rt" }, "out:rt"),
        o("rd", "rd Â· [15:11]", 5, { kind: "field", field: "rd" }, "out:rd"),
        o("immediate", "inmediato Â· [15:0]", 16, { kind: "field", field: "immediate" }, "out:immediate"),
        o("funct", "funct Â· [5:0]", 6, { kind: "field", field: "funct" }, "out:funct"),
        o("jumpIndex", "Ã­ndice j Â· [25:0]", 26, { kind: "field", field: "jumpIndex" }, "out:jumpIndex"),
      ], { icon: "31:0" }),
    ],
  },
  registerFile: {
    purpose: "Dos selectores de lectura consultan en paralelo el arreglo de 32 registros. El decodificador activa una posiciÃ³n para escribir, salvo que el destino sea $zero.",
    width: 940, height: 560,
    elements: [
      e("readRs", "Selector de lectura Â· rs", "Usa el Ã­ndice rs para escoger una de las 32 palabras y entregar el dato del primer puerto.", "readPort", "mux2", 225, 55,
        [i("index", "Ãndice rs", 5, "in:readRs")],
        [o("data", "Dato 1", 32, { kind: "registerRead", indexInput: "index", outputPort: "readData1" }, "out:readData1")], { icon: "RS" }),
      e("readRt", "Selector de lectura Â· rt", "Usa el Ã­ndice rt para la segunda lectura, independiente de la primera.", "readPort", "mux2", 225, 185,
        [i("index", "Ãndice rt", 5, "in:readRt")],
        [o("data", "Dato 2", 32, { kind: "registerRead", indexInput: "index", outputPort: "readData2" }, "out:readData2")], { icon: "RT" }),
      e("writeDecoder", "Decodificador de escritura", "Convierte el Ã­ndice de cinco bits en una selecciÃ³n de registro. La escritura solo se habilita si RegWrite estÃ¡ activo y el destino no es $zero.", "writeDecoder", "control", 225, 345,
        [i("index", "Registro destino", 5, "in:writeRegister"), i("enable", "RegWrite", 1, "in:regWrite")],
        [o("selectedIndex", "Ãndice seleccionado", 5, { kind: "copy", input: "index" }, "array.index"), o("writeEnable", "Habilitar escritura", 1, { kind: "writeEnable", indexInput: "index", enableInput: "enable" }, "array.enable")], { icon: "5â†’32" }),
      e("array", "Arreglo de 32 registros", "Almacena 32 palabras de 32 bits. $zero permanece en cero. La tabla lateral permite inspeccionar los valores del estado actual.", "registerArray", "registerFile", 510, 200,
        [i("index", "Ãndice destino", 5, "writeDecoder.selectedIndex"), i("data", "Dato de escritura", 32, "in:writeData"), i("enable", "Escritura habilitada", 1, "writeDecoder.writeEnable")],
        [o("cell", "Celda destino actual", 32, { kind: "registerCell", indexInput: "index" })], { icon: "32Ã—32", detailKind: "registers" }),
    ],
  },
  control: {
    purpose: "El decodificador combina el opcode con el control cableado para producir seÃ±ales de selecciÃ³n, lectura/escritura y operaciÃ³n de la ALU.",
    width: 940, height: 610,
    elements: [e("decoder", "Decodificador de instrucciones", "Traduce el opcode de la instrucciÃ³n actual en las seÃ±ales de control visibles a la derecha. Los valores mostrados proceden de la salida real del simulador.", "controlDecoder", "control", 345, 80,
      [i("opcode", "opcode", 6, "in:opcode")],
      [
        o("regDst", "RegDst", 1, { kind: "external", port: "regDst" }, "out:regDst"),
        o("aluSrc", "ALUSrc", 1, { kind: "external", port: "aluSrc" }, "out:aluSrc"),
        o("memToReg", "MemtoReg", 1, { kind: "external", port: "memToReg" }, "out:memToReg"),
        o("regWrite", "RegWrite", 1, { kind: "external", port: "regWrite" }, "out:regWrite"),
        o("memRead", "MemRead", 1, { kind: "external", port: "memRead" }, "out:memRead"),
        o("memWrite", "MemWrite", 1, { kind: "external", port: "memWrite" }, "out:memWrite"),
        o("branch", "Branch", 1, { kind: "external", port: "branch" }, "out:branch"),
        o("jump", "Jump", 1, { kind: "external", port: "jump" }, "out:jump"),
        o("aluOp", "ALUOp", 2, { kind: "external", port: "aluOp" }, "out:aluOp"),
      ], { icon: "CTRL" }),
    ],
  },
  aluControl: {
    purpose: "La lÃ³gica de control de ALU combina ALUOp con funct cuando se necesita distinguir la operaciÃ³n aritmÃ©tico-lÃ³gica concreta.",
    width: 940, height: 430,
    elements: [e("decoder", "Selector de funciÃ³n ALU", "Interpreta ALUOp y funct; su salida numÃ©rica selecciona suma, resta, AND, OR o comparaciÃ³n con signo.", "aluDecoder", "control", 355, 145,
      [i("aluOp", "ALUOp", 2, "in:aluOp"), i("funct", "funct", 6, "in:funct")],
      [o("operation", "OperaciÃ³n ALU", 4, { kind: "external", port: "operation" }, "out:operation")], { icon: "ALU C" }),
    ],
  },
  mux2: {
    purpose: "Un multiplexor 2:1 propaga A cuando select vale 0 y B cuando vale 1. No inventa un resultado cuando la selecciÃ³n estÃ¡ ausente o no es vÃ¡lida.",
    width: 940, height: 430,
    elements: [e("mux", "Selector A/B", "La entrada de control decide cuÃ¡l de los dos buses llega a la salida.", "multiplexer", "mux2", 360, 145,
      [i("a", "Entrada A", "config", "in:a"), i("b", "Entrada B", "config", "in:b"), i("select", "SelecciÃ³n", 1, "in:select")],
      [o("value", "Bus elegido", "config", { kind: "mux", selectInput: "select", alternatives: { 0: "a", 1: "b" } }, "out:value")], { icon: "A/B" }),
    ],
  },
  adder: {
    purpose: "Un sumador de 32 bits calcula a+b con aritmÃ©tica modular. La vista resume la cadena de acarreos por grupos de ocho bits.",
    width: 940, height: 450,
    elements: [e("ripple", "Cadena de sumadores completos Â· 32 bits", "Cada etapa suma un bit de A, un bit de B y el acarreo entrante. El resultado recorre los 32 bits.", "rippleAdder", "adder", 340, 130,
      [i("a", "Sumando A", 32, "in:a"), i("b", "Sumando B", 32, "in:b")],
      [o("sum", "Suma", 32, { kind: "add", aInput: "a", bInput: "b" }, "out:sum"), o("carryOut", "Acarreo C32", 1, { kind: "carryOut", aInput: "a", bInput: "b" })],
      { icon: "+", detailKind: "carryChain" }),
    ],
  },
  signExtend: {
    purpose: "Los 16 bits bajos pasan directamente. El bit de signo (bit 15) se replica en las posiciones 16 a 31.",
    width: 940, height: 430,
    elements: [e("extension", "Extensor de 16 a 32 bits", "Concatena diecisÃ©is copias del bit de signo con el inmediato original.", "signExtender", "signExtend", 355, 145,
      [i("value", "Inmediato de 16 bits", 16, "in:value")],
      [o("extended", "Valor extendido", 32, { kind: "signExtend", input: "value" }, "out:extended")], { icon: "16â†’32", detailKind: "sign" }),
    ],
  },
  shiftLeft2: {
    purpose: "El desplazador mueve el vector dos posiciones hacia la izquierda. Los dos bits bajos del resultado son cero.",
    width: 940, height: 430,
    elements: [e("shifter", "Cableado de desplazamiento << 2", "Conecta el bit de entrada i con el bit de salida i+2; las posiciones 1:0 se fijan a cero.", "barrelShift", "shiftLeft2", 355, 145,
      [i("value", "Entrada", 32, "in:value")],
      [o("shifted", "Salida desplazada", 32, { kind: "shiftLeft2", input: "value" }, "out:shifted")], { icon: "<< 2", detailKind: "shift" }),
    ],
  },
  alu: {
    purpose: "Las rutas de suma, resta, AND, OR y comparaciÃ³n se calculan a partir de los dos operandos. El selector usa ALUControl para entregar la salida real.",
    width: 940, height: 640,
    elements: [
      e("add", "Sumador A + B", "Calcula la opciÃ³n de suma de 32 bits.", "aluOperation", "adder", 220, 32,
        [i("a", "A", 32, "in:a"), i("b", "B", 32, "in:b")], [o("value", "Suma", 32, { kind: "aluOp", operation: "add", aInput: "a", bInput: "b" }, "select.add")], { icon: "+", width: 175 }),
      e("sub", "Restador A âˆ’ B", "Calcula la opciÃ³n de resta de 32 bits.", "aluOperation", "alu", 430, 32,
        [i("a", "A", 32, "in:a"), i("b", "B", 32, "in:b")], [o("value", "Resta", 32, { kind: "aluOp", operation: "sub", aInput: "a", bInput: "b" }, "select.sub")], { icon: "âˆ’", width: 175 }),
      e("and", "Compuerta AND", "Combina cada par de bits con la operaciÃ³n AND.", "aluOperation", "logicGate", 220, 165,
        [i("a", "A", 32, "in:a"), i("b", "B", 32, "in:b")], [o("value", "AND", 32, { kind: "aluOp", operation: "and", aInput: "a", bInput: "b" }, "select.and")], { icon: "AND", gateType: "AND", width: 175 }),
      e("or", "Compuerta OR", "Combina cada par de bits con la operaciÃ³n OR.", "aluOperation", "logicGate", 430, 165,
        [i("a", "A", 32, "in:a"), i("b", "B", 32, "in:b")], [o("value", "OR", 32, { kind: "aluOp", operation: "or", aInput: "a", bInput: "b" }, "select.or")], { icon: "OR", gateType: "OR", width: 175 }),
      e("slt", "Comparador con signo", "Entrega uno si el operando A, interpretado con signo, es menor que B; en otro caso entrega cero.", "aluOperation", "control", 325, 298,
        [i("a", "A", 32, "in:a"), i("b", "B", 32, "in:b")], [o("value", "SLT", 32, { kind: "aluOp", operation: "slt", aInput: "a", bInput: "b" }, "select.slt")], { icon: "<", width: 175 }),
      e("select", "Selector de operaciÃ³n", "ALUControl 0â€“4 selecciona suma, resta, AND, OR o SLT, en ese orden.", "aluSelector", "alu", 615, 175,
        [i("add", "Suma", 32, "add.value"), i("sub", "Resta", 32, "sub.value"), i("and", "AND", 32, "and.value"), i("or", "OR", 32, "or.value"), i("slt", "SLT", 32, "slt.value"), i("operation", "ALUControl", 4, "in:operation")],
        [o("result", "Resultado", 32, { kind: "aluSelect" }, "out:result")], { icon: "SEL", width: 190 }),
      e("zero", "Detector de cero", "Compara el resultado real con cero; la salida Zero se activa cuando ambos son iguales.", "zeroDetector", "branchAnd", 615, 455,
        [i("result", "Resultado ALU", 32, "select.result")], [o("zero", "Zero", 1, { kind: "zero", input: "result" }, "out:zero")], { icon: "=0", width: 190 }),
    ],
  },
  branchAnd: {
    purpose: "La compuerta AND toma la rama cuando Branch y Zero son uno a la vez.",
    width: 940, height: 430,
    elements: [e("and", "Compuerta AND de rama", "Implementa Branch âˆ§ Zero. La salida controla el multiplexor de siguiente PC.", "logicGate", "logicGate", 355, 145,
      [i("branch", "Branch", 1, "in:branch"), i("zero", "Zero", 1, "in:zero")],
      [o("taken", "Tomar rama", 1, { kind: "logic", operation: "AND", inputs: ["branch", "zero"] }, "out:taken")], { icon: "AND", gateType: "AND" }),
    ],
  },
  jumpTarget: {
    purpose: "Forma la direcciÃ³n MIPS de salto con PC+4[31:28], el Ã­ndice de 26 bits y dos ceros de alineaciÃ³n.",
    width: 940, height: 440,
    elements: [e("concat", "Concatenador de direcciÃ³n j", "Concatena los tres campos en ese orden; no suma los valores.", "jumpConcat", "jumpTarget", 350, 125,
      [i("index", "Ãndice [25:0]", 26, "in:index"), i("pcPlus4", "PC+4 [31:28]", 32, "in:pcPlus4")],
      [o("target", "Destino [31:0]", 32, { kind: "jumpTarget", indexInput: "index", pcInput: "pcPlus4" }, "out:target")], { icon: "{â€¦}" }),
    ],
  },
  dataMemory: {
    purpose: "El decodificador usa una direcciÃ³n byte para elegir la palabra. La memoria entrega el dato leÃ­do y conserva celdas de 32 bits; lw/sw requieren alineaciÃ³n de cuatro bytes.",
    width: 940, height: 520,
    elements: [
      e("decoder", "Decodificador de direcciÃ³n", "Selecciona la palabra direccionada. Las direcciones MIPS son de byte y deben estar alineadas para lw/sw.", "addressDecoder", "control", 220, 195,
        [i("address", "DirecciÃ³n byte", 32, "in:address")], [o("row", "Ãndice de palabra Â· direcciÃ³n >> 2", 32, { kind: "wordIndex", input: "address" }, "array.row")], { icon: "ADDR" }),
      e("array", "Arreglo de memoria de datos", "Almacena palabras de 32 bits. MemRead y MemWrite habilitan las operaciones del ciclo actual.", "dataArray", "dataMemory", 500, 120,
        [i("row", "Ãndice de palabra", 32, "decoder.row"), i("address", "DirecciÃ³n byte", 32, "in:address"), i("writeData", "Dato de escritura", 32, "in:writeData"), i("memRead", "MemRead", 1, "in:memRead"), i("memWrite", "MemWrite", 1, "in:memWrite")],
        [o("readData", "Palabra leÃ­da", 32, { kind: "external", port: "readData" }, "out:readData"), o("stored", "Celda actual", 32, { kind: "memoryCell", addressInput: "address" })], { icon: "RAM", detailKind: "memory" }),
    ],
  },
  constant: {
    purpose: "Una fuente constante pone en el bus el valor configurado en la instancia. El ancho tambiÃ©n pertenece a la configuraciÃ³n.",
    width: 940, height: 420,
    elements: [e("source", "Fuente de constante", "Entrega exactamente el valor y el ancho indicados en la configuraciÃ³n del bloque.", "constantSource", "constant", 365, 135,
      [], [o("value", "Valor constante", "config", { kind: "external", port: "value" }, "out:value")], { icon: "K", detailKind: "constant" }),
    ],
  },
};

function readSource(source, values, signals) {
  if (!source) return null;
  if (source.startsWith("in:")) return signals?.inputs?.[source.slice(3)] ?? null;
  if (source.startsWith("out:")) return signals?.outputs?.[source.slice(4)] ?? null;
  const separator = source.lastIndexOf(".");
  if (separator < 0) return null;
  return values[source.slice(0, separator) + "." + source.slice(separator + 1)] ?? null;
}

const u32 = (value) => Number(value) >>> 0;
const signed32 = (value) => value | 0;

function calcOutput(calc, inputs, node, signals, runtime) {
  if (!calc) return null;
  if (calc.kind === "external") return signals?.outputs?.[calc.port] ?? null;
  if (calc.kind === "copy") return inputs[calc.input] ?? null;
  if (calc.kind === "wordIndex") {
    const address = inputs[calc.input];
    return address == null ? null : u32(address) >>> 2;
  }
  if (calc.kind === "field") {
    const word = inputs.instruction;
    if (word == null) return null;
    const shifts = { opcode: 26, rs: 21, rt: 16, rd: 11, immediate: 0, funct: 0, jumpIndex: 0 };
    const masks = { opcode: 0x3f, rs: 0x1f, rt: 0x1f, rd: 0x1f, immediate: 0xffff, funct: 0x3f, jumpIndex: 0x03ffffff };
    return (u32(word) >>> shifts[calc.field]) & masks[calc.field];
  }
  if (calc.kind === "registerRead" || calc.kind === "registerCell") {
    const index = inputs[calc.indexInput];
    if (index == null) return null;
    const observed = signals?.outputs?.[calc.outputPort];
    if (observed !== null && observed !== undefined) return u32(observed);
    return !Array.isArray(runtime?.registers) ? null : u32(runtime.registers[index & 31]);
  }
  if (calc.kind === "writeEnable") {
    const index = inputs[calc.indexInput]; const enable = inputs[calc.enableInput];
    return index == null || enable == null ? null : enable === 1 && (index & 31) !== 0 ? 1 : 0;
  }
  if (calc.kind === "memoryCell") {
    const address = inputs[calc.addressInput];
    return address == null || !runtime?.memory ? null : u32(runtime.memory[u32(address)] ?? 0);
  }
  if (calc.kind === "add" || calc.kind === "carryOut") {
    const a = inputs[calc.aInput]; const b = inputs[calc.bInput];
    if (a == null || b == null) return null;
    const total = BigInt(u32(a)) + BigInt(u32(b));
    return calc.kind === "add" ? Number(total & 0xffffffffn) : Number((total >> 32n) & 1n);
  }
  if (calc.kind === "mux") {
    const select = inputs[calc.selectInput];
    const choice = calc.alternatives?.[select];
    return choice ? inputs[choice] ?? null : null;
  }
  if (calc.kind === "signExtend") {
    const value = inputs[calc.input];
    return value == null ? null : u32((value & 0xffff) << 16 >> 16);
  }
  if (calc.kind === "shiftLeft2") {
    const value = inputs[calc.input];
    return value == null ? null : u32(value << 2);
  }
  if (calc.kind === "aluOp") {
    const a = inputs[calc.aInput]; const b = inputs[calc.bInput];
    if (a == null || b == null) return null;
    if (calc.operation === "add") return u32(a + b);
    if (calc.operation === "sub") return u32(a - b);
    if (calc.operation === "and") return u32(a & b);
    if (calc.operation === "or") return u32(a | b);
    if (calc.operation === "slt") return signed32(a) < signed32(b) ? 1 : 0;
  }
  if (calc.kind === "aluSelect") {
    const operation = inputs.operation;
    const key = ["add", "sub", "and", "or", "slt"][operation];
    return key ? inputs[key] ?? null : null;
  }
  if (calc.kind === "zero") {
    const result = inputs[calc.input];
    return result == null ? null : u32(result) === 0 ? 1 : 0;
  }
  if (calc.kind === "logic") {
    const values = calc.inputs.map((id) => inputs[id]);
    if (values.some((value) => value == null)) return null;
    if (calc.operation === "AND") return values.every((value) => value === 1) ? 1 : 0;
    if (calc.operation === "OR") return values.some((value) => value === 1) ? 1 : 0;
  }
  if (calc.kind === "jumpTarget") {
    const index = inputs[calc.indexInput]; const pc = inputs[calc.pcInput];
    return index == null || pc == null ? null : u32((pc & 0xf0000000) | ((index & 0x03ffffff) << 2));
  }
  return null;
}

export function getComponentInternalDefinition(nodeOrType) {
  const type = typeof nodeOrType === "string" ? nodeOrType : nodeOrType?.type;
  const definition = COMPONENT_INTERNALS[type];
  if (!definition) return null;
  return { ...definition, type, title: typeof nodeOrType === "string" ? NODE_INFO[type]?.title : nodeOrType?.name || NODE_INFO[type]?.title };
}

export function evaluateComponentInternal(node, signals, runtime) {
  const definition = getComponentInternalDefinition(node);
  if (!definition) return null;
  const values = {};
  const elementSignals = {};
  for (const item of definition.elements) {
    const inputs = Object.fromEntries(item.inputs.map((port) => [port.id, readSource(port.source, values, signals)]));
    const outputs = {};
    for (const port of item.outputs) outputs[port.id] = calcOutput(port.calc, inputs, node, signals, runtime);
    for (const [portId, value] of Object.entries(outputs)) values[item.id + "." + portId] = value;
    elementSignals[item.id] = { inputs, outputs };
  }

  const links = [];
  for (const item of definition.elements) {
    for (const port of item.inputs) {
      const width = port.width === "config" ? Number(node?.config?.width || 32) : port.width;
      links.push({ id: item.id + ":input:" + port.id, from: port.source, to: item.id + "." + port.id, width, value: readSource(port.source, values, signals) });
    }
    for (const port of item.outputs) {
      if (!port.to) continue;
      const width = port.width === "config" ? Number(node?.config?.width || 32) : port.width;
      links.push({ id: item.id + ":output:" + port.id, from: item.id + "." + port.id, to: port.to, width, value: values[item.id + "." + port.id] ?? null });
    }
  }
  return { definition, elementSignals, links };
}

export function getComponentBoundary(node, signals) {
  const specs = getPortSpecs(node);
  const normalize = (port) => ({ ...port, width: port.width === "config" ? widthOf(node, port.id) : port.width });
  const inputs = (specs?.inputs || []).map((port) => ({ ...normalize(port), value: signals?.inputs?.[port.id] ?? null }));
  const outputs = (specs?.outputs || []).map((port) => ({ ...normalize(port), value: signals?.outputs?.[port.id] ?? null }));
  return { inputs, outputs };
}

export function getComponentStateRows(detailKind, runtime, node, signals) {
  if (detailKind === "registers") {
    return (runtime?.registers || []).map((value, index) => ({ label: registerName(index), address: index, value: index === 0 ? 0 : value, width: 32 }));
  }
  if (detailKind === "memory") {
    return Object.entries(runtime?.memory || {})
      .map(([address, value]) => ({ label: "0x" + (Number(address) >>> 0).toString(16).padStart(8, "0"), address: Number(address) >>> 0, value, width: 32 }))
      .sort((a, b) => a.address - b.address);
  }
  if (detailKind === "constant") return [{ label: "Valor configurado", value: node?.config?.value ?? null, width: Number(node?.config?.width || 32) }];
  if (detailKind === "instruction") return [{ label: "Palabra servida por ROM", value: signals?.outputs?.instruction ?? null, width: 32 }];
  return [];
}

export function formatInternalSignal(value, width) {
  return signalText(value, width === "config" ? 32 : width || 32);
}

export function getInternalDetails(elementDefinition, elementSignal, node, runtime) {
  if (elementDefinition.detailKind === "carryChain") {
    const a = elementSignal?.inputs?.a; const b = elementSignal?.inputs?.b;
    if (a == null || b == null) return [];
    const carries = [0];
    let carry = 0;
    for (let bit = 0; bit < 32; bit += 1) {
      carry = ((a >>> bit) & 1) + ((b >>> bit) & 1) + carry > 1 ? 1 : 0;
      if ((bit + 1) % 8 === 0) carries.push(carry);
    }
    return carries.map((value, index) => ({ label: "Acarreo C" + (index * 8), value, width: 1 }));
  }
  if (elementDefinition.detailKind === "sign") {
    const value = elementSignal?.inputs?.value;
    return value == null ? [] : [{ label: "Bit de signo replicado Â· bit 15 â†’ bits 31:16", value: (value >>> 15) & 1, width: 1 }];
  }
  if (elementDefinition.detailKind === "shift") {
    const value = elementSignal?.inputs?.value;
    return value == null ? [] : [{ label: "Bits insertados Â· salida [1:0]", value: 0, width: 2 }, { label: "Bits desplazados Â· salida [31:2]", value: u32(value << 2) >>> 2, width: 30 }];
  }
  return [];
}


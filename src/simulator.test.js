import assert from "node:assert/strict";
import test from "node:test";
import {
  assembleProgram,
  createDefaultGraph,
  getPortSpecs,
  initialRuntime,
  parseInitialState,
  stepCircuit,
  validateModuleDefinition,
} from "./simulator.js";

const BASE_PC = 0x00400000;

function setup(source, registers = "", memory = "", graph = createDefaultGraph()) {
  const initial = parseInitialState(`0x${BASE_PC.toString(16)}`, registers, memory);
  const program = assembleProgram(source, initial.pc);
  return { graph, program, runtime: initialRuntime(initial) };
}

function step(state) {
  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.equal(result.error, undefined, result.error);
  assert.equal(result.done, undefined, result.reason);
  state.runtime = result.runtime;
  return result;
}

function nodeOfType(graph, type, index = 0) {
  const node = graph.nodes.filter((candidate) => candidate.type === type)[index];
  assert.ok(node, `Falta el componente ${type} en el datapath.`);
  return node;
}

function wireBetween(graph, from, fromPort, to, toPort) {
  const wire = graph.wires.find((candidate) => candidate.from === from && candidate.fromPort === fromPort && candidate.to === to && candidate.toPort === toPort);
  assert.ok(wire, `Falta el cable ${from}.${fromPort} â†’ ${to}.${toPort}.`);
  return wire;
}

let extraWireNumber = 0;
function testWire(from, fromPort, to, toPort, prefix = "qa") {
  extraWireNumber += 1;
  return { id: `${prefix}-wire-${extraWireNumber}`, from, fromPort, to, toPort };
}

function testNode(id, type, config = {}, name = id) {
  return { id, type, name, x: 0, y: 0, config };
}

function moduleInputNode(id, portId, width, label = portId) {
  return testNode(id, "moduleInput", { portId, width, label }, `Entrada ${label}`);
}

function moduleOutputNode(id, portId, width, label = portId) {
  return testNode(id, "moduleOutput", { portId, width, label }, `Salida ${label}`);
}

function makeGateDefinition(operation, id = `qa-${operation.toLowerCase()}`) {
  const inputs = operation === "NOT"
    ? [{ id: "a", label: "A", width: 1 }]
    : [{ id: "a", label: "A", width: 1 }, { id: "b", label: "B", width: 1 }];
  const nodes = [
    moduleInputNode("input-a", "a", 1, "A"),
    ...(operation === "NOT" ? [] : [moduleInputNode("input-b", "b", 1, "B")]),
    testNode("gate", "logicGate", { operation }, `Puerta ${operation}`),
    moduleOutputNode("output-y", "y", 1, "Y"),
  ];
  const wires = [testWire("input-a", "value", "gate", "a", id)];
  if (operation !== "NOT") wires.push(testWire("input-b", "value", "gate", "b", id));
  wires.push(testWire("gate", "value", "output-y", "value", id));
  return { id, name: `MÃ³dulo ${operation}`, inputs, outputs: [{ id: "y", label: "Y", width: 1 }], nodes, wires };
}

function insertModuleOnRegisterWrite(state, definition, values, definitions = [definition]) {
  state.graph.modules = definitions;
  const control = nodeOfType(state.graph, "control");
  const registerFile = state.graph.roles.registerFile;
  state.graph.wires = state.graph.wires.filter((wire) => !(wire.from === control.id && wire.fromPort === "regWrite" && wire.to === registerFile && wire.toPort === "regWrite"));

  const instanceId = `qa-instance-${definition.id}`;
  state.graph.nodes.push(testNode(instanceId, "module", { definitionId: definition.id }, definition.name));
  for (const [portId, value] of Object.entries(values)) {
    const sourceId = `qa-constant-${definition.id}-${portId}`;
    state.graph.nodes.push(testNode(sourceId, "constant", { width: 1, value }, `Constante ${portId}=${value}`));
    state.graph.wires.push(testWire(sourceId, "value", instanceId, portId));
  }
  state.graph.wires.push(testWire(instanceId, "y", registerFile, "regWrite"));
  return instanceId;
}

function makeSplitJoinDefinition({ id = "qa-split-join", splitWidths = [16, 16], joinWidths = splitWidths } = {}) {
  const segments = (widths) => widths.map((width, index) => ({ id: index === 0 ? "low" : index === 1 ? "high" : `part${index}`, label: `Segmento ${index}`, width }));
  const splitSegments = segments(splitWidths);
  const joinSegments = segments(joinWidths);
  const nodes = [
    moduleInputNode("input-word", "word", 32, "palabra"),
    testNode("splitter", "busSplitter", { width: 32, segments: splitSegments }, "Divisor"),
    testNode("joiner", "busJoiner", { width: 32, segments: joinSegments }, "Reunidor"),
    moduleOutputNode("output-result", "result", 32, "resultado"),
  ];
  const wires = [testWire("input-word", "value", "splitter", "value", id)];
  for (const segment of splitSegments) {
    wires.push(testWire("splitter", segment.id, "joiner", segment.id, id));
  }
  wires.push(testWire("joiner", "value", "output-result", "value", id));
  return {
    id,
    name: "Divisor y reunidor",
    inputs: [{ id: "word", label: "palabra", width: 32 }],
    outputs: [{ id: "result", label: "resultado", width: 32 }],
    nodes,
    wires,
  };
}

function runtimeSnapshot(runtime) {
  return { pc: runtime.pc, registers: [...runtime.registers], memory: { ...runtime.memory }, cycles: runtime.cycles };
}

test("add: la palabra binaria se decodifica y la ruta escribe el resultado", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  const instruction = state.program.instructions[0];
  const expectedWord = 0x01095020;
  assert.equal(instruction.encoding, expectedWord);
  assert.equal(instruction.encoding.toString(2).padStart(32, "0"), "00000001000010010101000000100000");

  const result = step(state);
  const fields = nodeOfType(state.graph, "fields");
  const alu = nodeOfType(state.graph, "alu");
  const registers = state.graph.roles.registerFile;
  const pcNode = state.graph.roles.pc;
  const writebackMux = nodeOfType(state.graph, "mux2", 2);
  const decoded = result.nodeSignals[fields.id].outputs;

  assert.deepEqual(
    { opcode: decoded.opcode, rs: decoded.rs, rt: decoded.rt, rd: decoded.rd, funct: decoded.funct },
    { opcode: 0, rs: 8, rt: 9, rd: 10, funct: 32 },
  );
  assert.equal(result.nodeSignals[alu.id].outputs.result, 12);
  assert.equal(result.nodeSignals[registers].inputs.regWrite, 1);
  assert.equal(result.registerWrite.register, 10);
  assert.equal(result.registerWrite.value, 12);
  assert.equal(state.runtime.registers[10], 12);
  assert.equal(state.runtime.pc, BASE_PC + 4);
  assert.equal(state.runtime.cycles, 1);

  const fetchWire = wireBetween(state.graph, pcNode, "value", state.graph.roles.instructionMemory, "address");
  const writebackWire = wireBetween(state.graph, writebackMux.id, "value", registers, "writeData");
  assert.equal(result.wireValues[fetchWire.id], BASE_PC);
  assert.equal(result.wireValues[writebackWire.id], 12);
  assert.ok(result.activeWires.has(fetchWire.id));
  assert.ok(result.activeWires.has(writebackWire.id));
});

test("sub, and, or y slt ejecutan sus operaciones de ALU", () => {
  const state = setup(
    "sub $t2, $t0, $t1\nand $t3, $t0, $t1\nor $t4, $t0, $t1\nslt $t5, $t0, $t1",
    "$t0 = 7\n$t1 = 5",
  );
  for (let index = 0; index < 4; index += 1) step(state);

  assert.equal(state.runtime.registers[10], 2);
  assert.equal(state.runtime.registers[11], 5);
  assert.equal(state.runtime.registers[12], 7);
  assert.equal(state.runtime.registers[13], 0);
  assert.equal(state.runtime.pc, BASE_PC + 16);
  assert.equal(state.runtime.cycles, 4);
});

test("slt compara operandos como enteros con signo", () => {
  const state = setup("slt $t2, $t0, $t1", "$t0 = -7\n$t1 = 5");
  step(state);
  assert.equal(state.runtime.registers[10], 1);
});

test("addi extiende el inmediato negativo con signo", () => {
  const state = setup("addi $t2, $t0, -3", "$t0 = 7");
  const result = step(state);
  assert.equal(result.nodeSignals[nodeOfType(state.graph, "signExtend").id].outputs.extended, 0xfffffffd);
  assert.equal(state.runtime.registers[10], 4);
});

test("lw lee una palabra de una direcciÃ³n de byte alineada", () => {
  const state = setup("lw $t2, 4($t0)", "$t0 = 0x10010000", "0x10010004 = 42");
  const result = step(state);
  assert.equal(result.registerWrite.register, 10);
  assert.equal(state.runtime.registers[10], 42);
});

test("sw escribe una palabra en memoria y reporta la direcciÃ³n", () => {
  const state = setup("sw $t1, 8($t0)", "$t0 = 0x10010000\n$t1 = 0x12345678");
  const result = step(state);
  assert.deepEqual(result.memoryWrite, { address: 0x10010008, value: 0x12345678 });
  assert.equal(state.runtime.memory[0x10010008], 0x12345678);
});

test("lw desalineado informa un error y no modifica registros ni ciclos", () => {
  const state = setup("lw $t2, 1($t0)", "$t0 = 0x10010000\n$t2 = 9", "0x10010000 = 42");
  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /desalinead/i);
  assert.equal(state.runtime.registers[10], 9);
  assert.equal(state.runtime.cycles, 0);
});

test("sw desalineado informa un error y no modifica memoria ni ciclos", () => {
  const state = setup("sw $t1, 1($t0)", "$t0 = 0x10010000\n$t1 = 42", "0x10010000 = 9");
  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /desalinead/i);
  assert.equal(state.runtime.memory[0x10010000], 9);
  assert.equal(state.runtime.cycles, 0);
});

test("beq tomado salta a la etiqueta relativa a PC + 4", () => {
  const state = setup("beq $t0, $t1, destino\naddi $t2, $zero, 1\ndestino: addi $t2, $zero, 7", "$t0 = 4\n$t1 = 4");
  const result = step(state);
  assert.equal(result.nodeSignals[nodeOfType(state.graph, "branchAnd").id].outputs.taken, 1);
  assert.equal(state.runtime.pc, BASE_PC + 8);
  assert.equal(state.runtime.registers[10], 0);
});

test("beq no tomado continÃºa en la instrucciÃ³n siguiente", () => {
  const state = setup("beq $t0, $t1, destino\naddi $t2, $zero, 1\ndestino: addi $t2, $zero, 7", "$t0 = 4\n$t1 = 5");
  const result = step(state);
  assert.equal(result.nodeSignals[nodeOfType(state.graph, "branchAnd").id].outputs.taken, 0);
  assert.equal(state.runtime.pc, BASE_PC + 4);
  step(state);
  assert.equal(state.runtime.registers[10], 1);
});

test("j forma una direcciÃ³n alineada en la misma regiÃ³n de PC + 4", () => {
  const state = setup("j destino\naddi $t2, $zero, 1\ndestino: addi $t2, $zero, 7");
  const result = step(state);
  assert.equal(result.instruction.encoding >>> 26, 2);
  assert.equal(state.runtime.pc, BASE_PC + 8);
  assert.equal(state.runtime.registers[10], 0);
});

test("una entrada esencial sin conexiÃ³n detiene la simulaciÃ³n", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  const source = nodeOfType(state.graph, "control");
  const target = state.graph.nodes.find((node) => node.id === state.graph.roles.registerFile);
  const wire = wireBetween(state.graph, source.id, "regWrite", target.id, "regWrite");
  state.graph.wires = state.graph.wires.filter((candidate) => candidate.id !== wire.id);

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /conexi[oÃ³]n|seÃ±al/i);
});

test("una conexiÃ³n con anchuras incompatibles se rechaza", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  const control = nodeOfType(state.graph, "control");
  state.graph.wires.push({
    id: "qa-invalid-width",
    from: control.id,
    fromPort: "regWrite",
    to: state.graph.roles.registerFile,
    toPort: "writeData",
  });

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /anchuras incompatibles|no coincide/i);
});

test("dos seÃ±ales conectadas a la misma entrada se rechazan", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  state.graph.wires.push({
    id: "qa-second-driver",
    from: state.graph.roles.instructionMemory,
    fromPort: "instruction",
    to: state.graph.roles.pc,
    toPort: "next",
  });

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /mÃ¡s de una seÃ±al|mÃ¡s de un/i);
});

test("una conexiÃ³n que apunta a un componente inexistente se rechaza", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  state.graph.wires.push({
    id: "qa-missing-node",
    from: "componente-inexistente",
    fromPort: "value",
    to: state.graph.roles.pc,
    toPort: "next",
  });

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /apunta a un bloque que ya no existe/i);
});

test("una conexiÃ³n que usa un puerto de salida desconocido se rechaza", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  const wire = wireBetween(state.graph, state.graph.roles.pc, "value", state.graph.roles.instructionMemory, "address");
  wire.fromPort = "salida-inexistente";

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /salida desconocida/i);
});

test("una conexiÃ³n que usa un puerto de entrada desconocido se rechaza", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  const wire = wireBetween(state.graph, state.graph.roles.pc, "value", state.graph.roles.instructionMemory, "address");
  wire.toPort = "entrada-inexistente";

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /entrada desconocida/i);
});

test("un rol asignado a un tipo de componente incorrecto se rechaza", () => {
  const state = setup("add $t2, $t0, $t1", "$t0 = 7\n$t1 = 5");
  state.graph.roles.pc = state.graph.roles.instructionMemory;

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /asignado como.*contador de programa.*tipo correcto/i);
});

test("un opcode MIPS conocido pero no admitido por control da error localizado sin cambiar estado", () => {
  const state = setup("addi $t2, $zero, 1", "$t2 = 9");
  const instruction = state.program.instructions[0];
  instruction.encoding = (9 << 26) >>> 0; // slti, opcode MIPS vÃ¡lido fuera del subconjunto.
  const runtimeBefore = {
    pc: state.runtime.pc,
    registers: [...state.runtime.registers],
    memory: { ...state.runtime.memory },
    cycles: state.runtime.cycles,
  };

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /Unidad de control.*no puede producir una seÃ±al vÃ¡lida/i);
  assert.deepEqual(state.runtime, runtimeBefore);
});

test("las siete compuertas producen su tabla de verdad y NOT solo exige un pin", () => {
  const tables = {
    AND: { "0,0": 0, "0,1": 0, "1,0": 0, "1,1": 1 },
    OR: { "0,0": 0, "0,1": 1, "1,0": 1, "1,1": 1 },
    NOT: { "0": 1, "1": 0 },
    NAND: { "0,0": 1, "0,1": 1, "1,0": 1, "1,1": 0 },
    NOR: { "0,0": 1, "0,1": 0, "1,0": 0, "1,1": 0 },
    XOR: { "0,0": 0, "0,1": 1, "1,0": 1, "1,1": 0 },
    XNOR: { "0,0": 1, "0,1": 0, "1,0": 0, "1,1": 1 },
  };

  for (const [operation, table] of Object.entries(tables)) {
    const definition = makeGateDefinition(operation);
    assert.equal(validateModuleDefinition(definition).valid, true, `${operation}: definiciÃ³n vÃ¡lida`);
    const gatePorts = getPortSpecs(definition.nodes.find((node) => node.type === "logicGate"));
    assert.deepEqual(gatePorts.inputs.map((port) => port.id), operation === "NOT" ? ["a"] : ["a", "b"]);

    for (const [inputs, expected] of Object.entries(table)) {
      const [a, b] = inputs.split(",").map(Number);
      const state = setup("addi $t2, $zero, 7", "$t2 = 9");
      const values = operation === "NOT" ? { a } : { a, b };
      const instanceId = insertModuleOnRegisterWrite(state, definition, values);
      const result = step(state);
      const moduleResult = result.nodeSignals[instanceId];
      const internal = moduleResult.moduleSignals.nodeSignals.gate.outputs.value;

      assert.equal(internal, expected, `${operation}(${inputs}) en la compuerta interna`);
      assert.equal(moduleResult.outputs.y, expected, `${operation}(${inputs}) en la salida externa`);
      assert.equal(state.runtime.registers[10], expected === 1 ? 7 : 9, `${operation}(${inputs}) efecto en MIPS`);
      assert.equal(result.registerWrite?.register ?? null, expected === 1 ? 10 : null);
    }
  }
});

test("las definiciones de mÃ³dulo vÃ¡lidas pasan y las invÃ¡lidas se explican", () => {
  const valid = makeGateDefinition("NOT", "qa-valid-definition");
  assert.deepEqual(validateModuleDefinition(valid), { valid: true });

  const noOutputs = { id: "qa-no-outputs", name: "Sin salidas", inputs: [], outputs: [], nodes: [], wires: [] };
  const noOutputResult = validateModuleDefinition(noOutputs);
  assert.equal(noOutputResult.valid, false);
  assert.match(noOutputResult.error, /salida/i);

  const duplicatePorts = makeGateDefinition("NOT", "qa-duplicate-interface");
  duplicatePorts.inputs.push({ id: "a", label: "A duplicada", width: 1 });
  const duplicateResult = validateModuleDefinition(duplicatePorts);
  assert.equal(duplicateResult.valid, false);
  assert.match(duplicateResult.error, /repetido/i);

  const unknownGate = makeGateDefinition("NOT", "qa-unknown-operation");
  unknownGate.nodes.find((node) => node.type === "logicGate").config.operation = "IMAGINARIA";
  const gateResult = validateModuleDefinition(unknownGate);
  assert.equal(gateResult.valid, false);
  assert.match(gateResult.error, /operaciÃ³n desconocida/i);
});

test("los puertos de frontera deben ser Ãºnicos y corresponder a los puertos declarados", () => {
  const missingOutput = makeGateDefinition("NOT", "qa-missing-boundary-output");
  missingOutput.nodes = missingOutput.nodes.filter((node) => node.id !== "output-y");
  missingOutput.wires = missingOutput.wires.filter((wire) => wire.to !== "output-y");
  const missingResult = validateModuleDefinition(missingOutput);
  assert.equal(missingResult.valid, false);
  assert.match(missingResult.error, /exactamente un puerto de frontera.*salida/i);

  const duplicateOutput = makeGateDefinition("NOT", "qa-duplicate-boundary-output");
  duplicateOutput.nodes.push(moduleOutputNode("output-y-copy", "y", 1, "Y duplicada"));
  duplicateOutput.wires.push(testWire("gate", "value", "output-y-copy", "value", duplicateOutput.id));
  const duplicateResult = validateModuleDefinition(duplicateOutput);
  assert.equal(duplicateResult.valid, false);
  assert.match(duplicateResult.error, /exactamente un puerto de frontera.*salida/i);

  const mismatchedWidth = makeGateDefinition("NOT", "qa-boundary-width");
  mismatchedWidth.nodes.find((node) => node.id === "input-a").config.width = 2;
  const widthResult = validateModuleDefinition(mismatchedWidth);
  assert.equal(widthResult.valid, false);
  assert.match(widthResult.error, /ancho.*no coincide/i);

  const outsideState = setup("addi $t2, $zero, 1");
  outsideState.graph.nodes.push(moduleInputNode("qa-external-boundary", "a", 1));
  const before = runtimeSnapshot(outsideState.runtime);
  const outsideResult = stepCircuit(outsideState.graph, outsideState.program, outsideState.runtime);
  assert.match(outsideResult.error || "", /solo pueden usarse dentro de una definiciÃ³n/i);
  assert.deepEqual(outsideState.runtime, before);
});

test("una entrada requerida de mÃ³dulo necesita una Ãºnica fuente", () => {
  const missingSource = makeGateDefinition("AND", "qa-missing-internal-source");
  missingSource.wires = missingSource.wires.filter((wire) => !(wire.to === "gate" && wire.toPort === "a"));
  const missingResult = validateModuleDefinition(missingSource);
  assert.equal(missingResult.valid, false);
  assert.match(missingResult.error, /falta conectar.*entrada A/i);

  const doubleSource = makeGateDefinition("AND", "qa-double-internal-source");
  doubleSource.nodes.push(testNode("extra-source", "constant", { width: 1, value: 1 }, "Fuente extra"));
  doubleSource.wires.push(testWire("extra-source", "value", "gate", "a", doubleSource.id));
  const doubleResult = validateModuleDefinition(doubleSource);
  assert.equal(doubleResult.valid, false);
  assert.match(doubleResult.error, /recibe mÃ¡s de una seÃ±al/i);
});

test("divisor y reunidor exigen anchos de segmentos vÃ¡lidos", () => {
  const invalidSplitter = makeSplitJoinDefinition({ id: "qa-bad-splitter", splitWidths: [16, 15] });
  const splitterResult = validateModuleDefinition(invalidSplitter);
  assert.equal(splitterResult.valid, false);
  assert.match(splitterResult.error, /Divisor.*suman 31 bits.*deben sumar 32/i);

  const invalidJoiner = makeSplitJoinDefinition({ id: "qa-bad-joiner", joinWidths: [16, 17] });
  const joinerResult = validateModuleDefinition(invalidJoiner);
  assert.equal(joinerResult.valid, false);
  assert.match(joinerResult.error, /Reunidor.*superar 32 bits|Reunidor.*suman 33 bits/i);
});

test("splitter y joiner conservan el orden LSBâ†’MSB y su salida se usa en MIPS", () => {
  const definition = makeSplitJoinDefinition();
  assert.equal(validateModuleDefinition(definition).valid, true);
  const state = setup("sw $t1, 8($t0)", "$t0 = 0x10010000\n$t1 = 0x12345678");
  state.graph.modules = [definition];
  const sourceId = state.graph.roles.registerFile;
  const memoryId = state.graph.roles.dataMemory;
  const directWire = wireBetween(state.graph, sourceId, "readData2", memoryId, "writeData");
  state.graph.wires = state.graph.wires.filter((wire) => wire.id !== directWire.id);
  const instanceId = "qa-splitjoin-instance";
  state.graph.nodes.push(testNode(instanceId, "module", { definitionId: definition.id }, definition.name));
  state.graph.wires.push(testWire(sourceId, "readData2", instanceId, "word"));
  state.graph.wires.push(testWire(instanceId, "result", memoryId, "writeData"));

  const result = step(state);
  const signals = result.nodeSignals[instanceId].moduleSignals.nodeSignals;
  assert.equal(signals.splitter.outputs.low, 0x5678);
  assert.equal(signals.splitter.outputs.high, 0x1234);
  assert.equal(signals.joiner.inputs.low, 0x5678);
  assert.equal(signals.joiner.inputs.high, 0x1234);
  assert.equal(signals.joiner.outputs.value, 0x12345678);
  assert.equal(result.nodeSignals[instanceId].outputs.result, 0x12345678);
  assert.deepEqual(result.memoryWrite, { address: 0x10010008, value: 0x12345678 });
  assert.equal(state.runtime.memory[0x10010008], 0x12345678);
});

test("un mÃ³dulo anidado calcula su salida y expone seÃ±ales internas jerÃ¡rquicas", () => {
  const inner = makeGateDefinition("NOT", "qa-inner-not");
  const outer = {
    id: "qa-outer-not",
    name: "NOT anidado",
    inputs: [{ id: "a", label: "A", width: 1 }],
    outputs: [{ id: "y", label: "Y", width: 1 }],
    nodes: [
      moduleInputNode("outer-input", "a", 1, "A"),
      testNode("inner-instance", "module", { definitionId: inner.id }, "NOT interno"),
      moduleOutputNode("outer-output", "y", 1, "Y"),
    ],
    wires: [
      testWire("outer-input", "value", "inner-instance", "a", "qa-outer"),
      testWire("inner-instance", "y", "outer-output", "value", "qa-outer"),
    ],
  };
  assert.equal(validateModuleDefinition(outer, [inner, outer]).valid, true);

  const state = setup("addi $t2, $zero, 7", "$t2 = 9");
  const instanceId = insertModuleOnRegisterWrite(state, outer, { a: 1 }, [inner, outer]);
  const result = step(state);
  const outerSignals = result.nodeSignals[instanceId].moduleSignals;
  const innerSignals = outerSignals.nodeSignals["inner-instance"].moduleSignals;
  assert.equal(result.nodeSignals[instanceId].outputs.y, 0);
  assert.equal(innerSignals.nodeSignals.gate.outputs.value, 0);
  assert.equal(state.runtime.registers[10], 9);
  assert.equal(result.registerWrite, null);
});

test("un mÃ³dulo que se referencia a sÃ­ mismo se rechaza sin modificar el estado", () => {
  const recursive = {
    id: "qa-recursive",
    name: "MÃ³dulo recursivo",
    inputs: [{ id: "a", label: "A", width: 1 }],
    outputs: [{ id: "y", label: "Y", width: 1 }],
    nodes: [
      moduleInputNode("recursive-input", "a", 1, "A"),
      testNode("recursive-instance", "module", { definitionId: "qa-recursive" }, "Instancia recursiva"),
      moduleOutputNode("recursive-output", "y", 1, "Y"),
    ],
    wires: [
      testWire("recursive-input", "value", "recursive-instance", "a", "qa-recursive"),
      testWire("recursive-instance", "y", "recursive-output", "value", "qa-recursive"),
    ],
  };
  const validation = validateModuleDefinition(recursive);
  assert.equal(validation.valid, false);
  assert.match(validation.error, /circular|circular|circular/i);

  const state = setup("addi $t2, $zero, 7", "$t2 = 9");
  const instanceId = insertModuleOnRegisterWrite(state, recursive, { a: 1 });
  const before = runtimeSnapshot(state.runtime);
  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /dependencia circular/i);
  assert.deepEqual(state.runtime, before);
  assert.ok(state.graph.nodes.some((node) => node.id === instanceId));
});

test("un ciclo combinacional del mÃ³dulo detiene el paso sin mutar el estado MIPS", () => {
  const definition = makeGateDefinition("AND", "qa-cyclic-module");
  const externalB = definition.wires.find((wire) => wire.from === "input-b" && wire.to === "gate" && wire.toPort === "b");
  externalB.from = "gate";
  externalB.fromPort = "value";
  const validation = validateModuleDefinition(definition);
  assert.equal(validation.valid, false);
  assert.match(validation.error, /ciclo de seÃ±ales combinacionales/i);

  const state = setup("addi $t2, $zero, 7", "$t2 = 9");
  insertModuleOnRegisterWrite(state, definition, { a: 1, b: 0 });
  const before = runtimeSnapshot(state.runtime);
  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /ciclo de seÃ±ales combinacionales|ciclo combinacional en la seÃ±al/i);
  assert.deepEqual(state.runtime, before);
});

test("un ciclo en la ruta principal tambiÃ©n bloquea el paso sin cambiar el estado", () => {
  const state = setup("addi $t2, $zero, 1");
  const branchMux = nodeOfType(state.graph, "mux2", 3);
  const original = wireBetween(state.graph, nodeOfType(state.graph, "adder", 0).id, "sum", branchMux.id, "a");
  state.graph.wires = state.graph.wires.filter((wire) => wire.id !== original.id);
  state.graph.wires.push(testWire(branchMux.id, "value", branchMux.id, "a"));
  const before = runtimeSnapshot(state.runtime);

  const result = stepCircuit(state.graph, state.program, state.runtime);
  assert.match(result.error || "", /ciclo de seÃ±ales combinacionales/i);
  assert.deepEqual(state.runtime, before);
});

test("un puerto B con realimentaciÃ³n tardÃ­a no crea un ciclo si la salida del mÃ³dulo solo depende de A", () => {
  const definition = makeGateDefinition("NOT", "qa-late-unused-b");
  definition.inputs.push({ id: "b", label: "B", width: 1 });
  definition.nodes.push(moduleInputNode("input-b", "b", 1, "B"));
  assert.equal(validateModuleDefinition(definition).valid, true);

  const state = setup("addi $t2, $zero, 7", "$t2 = 9");
  const instanceId = insertModuleOnRegisterWrite(state, definition, { a: 0 });
  state.graph.wires.push(testWire(instanceId, "y", instanceId, "b"));

  const result = step(state);
  assert.equal(result.nodeSignals[instanceId].outputs.y, 1);
  assert.equal(result.nodeSignals[instanceId].inputs.b, 1);
  assert.equal(result.nodeSignals[instanceId].moduleSignals.nodeSignals.gate.outputs.value, 1);
  assert.deepEqual(result.registerWrite, { register: 10, value: 7 });
  assert.equal(state.runtime.registers[10], 7);
  assert.equal(state.runtime.pc, BASE_PC + 4);
  assert.equal(state.runtime.cycles, 1);
});

test("las salidas de un mÃ³dulo con varias salidas siguen sus entradas independientes", () => {
  const definition = {
    id: "qa-independent-outputs",
    name: "Salidas independientes",
    inputs: [
      { id: "a", label: "A", width: 1 },
      { id: "b", label: "B", width: 1 },
    ],
    outputs: [
      { id: "y", label: "Y", width: 1 },
      { id: "z", label: "Z", width: 1 },
    ],
    nodes: [
      moduleInputNode("input-a", "a", 1, "A"),
      moduleInputNode("input-b", "b", 1, "B"),
      moduleOutputNode("output-y", "y", 1, "Y"),
      moduleOutputNode("output-z", "z", 1, "Z"),
    ],
    wires: [
      testWire("input-a", "value", "output-y", "value", "qa-independent-outputs"),
      testWire("input-b", "value", "output-z", "value", "qa-independent-outputs"),
    ],
  };
  assert.equal(validateModuleDefinition(definition).valid, true);

  const state = setup("addi $t2, $zero, 7", "$t2 = 9");
  const instanceId = insertModuleOnRegisterWrite(state, definition, { a: 1, b: 0 });
  const memory = nodeOfType(state.graph, "dataMemory");
  const control = nodeOfType(state.graph, "control");
  state.graph.wires = state.graph.wires.filter((wire) => !(wire.from === control.id && wire.fromPort === "memWrite" && wire.to === memory.id && wire.toPort === "memWrite"));
  state.graph.wires.push(testWire(instanceId, "z", memory.id, "memWrite"));

  const result = step(state);
  assert.equal(result.nodeSignals[instanceId].outputs.y, 1);
  assert.equal(result.nodeSignals[instanceId].outputs.z, 0);
  assert.deepEqual(result.registerWrite, { register: 10, value: 7 });
  assert.equal(result.memoryWrite, null);
  assert.equal(state.runtime.registers[10], 7);
  assert.equal(state.runtime.pc, BASE_PC + 4);
  assert.equal(state.runtime.cycles, 1);
});

test("las definiciones rechazan identificadores inseguros de puerto y segmento", () => {
  const unsafePort = makeGateDefinition("NOT", "qa-unsafe-port");
  unsafePort.inputs[0].id = "__proto__";
  unsafePort.nodes.find((node) => node.id === "input-a").config.portId = "__proto__";
  const portResult = validateModuleDefinition(unsafePort);
  assert.equal(portResult.valid, false);
  assert.match(portResult.error || "", /__proto__|prototipo/i);

  const unsafeSegment = makeSplitJoinDefinition({ id: "qa-unsafe-segment" });
  unsafeSegment.nodes.find((node) => node.id === "splitter").config.segments[0].id = "__proto__";
  unsafeSegment.nodes.find((node) => node.id === "joiner").config.segments[0].id = "__proto__";
  const sliceWire = unsafeSegment.wires.find((wire) => wire.from === "splitter" && wire.fromPort === "low");
  sliceWire.fromPort = "__proto__";
  sliceWire.toPort = "__proto__";
  const segmentResult = validateModuleDefinition(unsafeSegment);
  assert.equal(segmentResult.valid, false);
  assert.match(segmentResult.error || "", /__proto__|prototipo/i);
});


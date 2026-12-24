import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  NODE_INFO, NODE_WIDTH, PALETTE, assembleProgram, createDefaultGraph, createNode, freshNode,
  getPortSpecs, initialRuntime, newWire, parseInitialState, parseNumber, signalText, registerName, stepCircuit, widthOf,
} from "./simulator.js";
import { ComponentSymbol } from "./ComponentSymbol.jsx";
import { InternalComponentView } from "./InternalComponentView.jsx";
import { ModuleStudio } from "./ModuleStudio.jsx";
import "./styles.css";

const DEFAULT_PC = "0x00400000";
const DEFAULT_ASSEMBLY = `addi $t0, $zero, 7
addi $t1, $zero, 5
add  $t2, $t0, $t1
sub  $t3, $t0, $t1
and  $t4, $t0, $t1
or   $t5, $t0, $t1
slt  $t6, $t3, $t0
sw   $t2, 0($zero)
lw   $s0, 0($zero)
beq  $s0, $t2, continuar
addi $t2, $zero, 0
continuar:
j    final
addi $t3, $zero, 99
final:
addi $v0, $zero, 1`;

const INITIAL_STATE = parseInitialState(DEFAULT_PC, "", "");
const INITIAL_PROGRAM = assembleProgram(DEFAULT_ASSEMBLY, INITIAL_STATE.pc);
const MODULES_STORAGE_KEY = "mips32-custom-modules";
const BUILT_IN_TYPES = new Set(PALETTE.map(([type]) => type));

function readSavedModules() {
  try {
    const saved = window.localStorage.getItem(MODULES_STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.id === "string" && typeof item.name === "string"
        && Array.isArray(item.inputs) && Array.isArray(item.outputs) && Array.isArray(item.nodes) && Array.isArray(item.wires))
      : [];
  } catch {
    return [];
  }
}

function initialGraph() {
  return { ...createDefaultGraph(), modules: readSavedModules() };
}

function hex(value, digits = 8) {
  return `0x${(Number(value) >>> 0).toString(16).padStart(digits, "0")}`;
}

function nodeHeight(node, moduleDefinitions) {
  const specs = getPortSpecs(node, moduleDefinitions);
  const count = Math.max(specs?.inputs?.length || 0, specs?.outputs?.length || 0, 1);
  return 58 + count * 26 + (BUILT_IN_TYPES.has(node.type) ? 25 : 0);
}

function getPortPosition(node, direction, portId, moduleDefinitions) {
  const specs = getPortSpecs(node, moduleDefinitions);
  const ports = direction === "input" ? specs?.inputs || [] : specs?.outputs || [];
  const index = ports.findIndex((port) => port.id === portId);
  return { x: node.x + (direction === "output" ? NODE_WIDTH : 0), y: node.y + 61 + index * 26 };
}

function wirePath(graph, wire) {
  const source = graph.nodes.find((node) => node.id === wire.from);
  const target = graph.nodes.find((node) => node.id === wire.to);
  if (!source || !target) return "";
  const a = getPortPosition(source, "output", wire.fromPort, graph.modules);
  const b = getPortPosition(target, "input", wire.toPort, graph.modules);
  if (b.x < a.x) return `M ${a.x} ${a.y} C ${a.x + 70} ${a.y}, ${a.x + 80} 22, ${(a.x + b.x) / 2} 22 S ${b.x - 55} ${b.y}, ${b.x} ${b.y}`;
  const curve = Math.max(55, (b.x - a.x) * 0.45);
  return `M ${a.x} ${a.y} C ${a.x + curve} ${a.y}, ${b.x - curve} ${b.y}, ${b.x} ${b.y}`;
}

function displaySignal(value, width) {
  return signalText(value, width);
}

function SignalValue({ value, width = 32 }) {
  return <span className={`signal-value ${value === null || value === undefined ? "is-empty" : ""}`}>{displaySignal(value, width)}</span>;
}

function PortRow({ node, port, direction, value, pending, onPort, moduleDefinitions }) {
  const output = direction === "output";
  const width = widthOf(node, port.id, moduleDefinitions);
  return (
    <div className={`port-row ${output ? "is-output" : "is-input"}`} title={`${port.label} Â· ${width} bits`}>
      {!output && <button className={`port-dot ${pending ? "pending" : ""}`} aria-label={`Entrada ${port.label}`} onClick={(event) => { event.stopPropagation(); onPort(node, port, direction); }} />}
      <span className="port-label">{port.label}</span>
      {output && <button className={`port-dot ${pending ? "pending" : ""}`} aria-label={`Salida ${port.label}`} onClick={(event) => { event.stopPropagation(); onPort(node, port, direction); }} />}
      <span className="port-bits">{width}b</span>
      <span className={`port-value ${value === null || value === undefined ? "quiet" : ""}`}>{value === null || value === undefined ? "â€”" : `0x${(Number(value) >>> 0).toString(16).slice(-6)}`}</span>
    </div>
  );
}

function DatapathNode({ node, graph, selected, signals, draft, invalid, onSelect, onPort, onDragStart, onDelete, onOpenInterior }) {
  const info = NODE_INFO[node.type] || NODE_INFO.module;
  const resolvedSpecs = getPortSpecs(node, graph.modules) || {};
  const specs = {
    inputs: Array.isArray(resolvedSpecs.inputs) ? resolvedSpecs.inputs : [],
    outputs: Array.isArray(resolvedSpecs.outputs) ? resolvedSpecs.outputs : [],
  };
  const isDraftSource = draft?.nodeId === node.id && draft?.portId;
  const hasSignal = [...Object.values(signals?.inputs || {}), ...Object.values(signals?.outputs || {})].some((value) => value !== null && value !== undefined);
  return (
    <article
      className={`node-card tone-${info.color} ${selected ? "is-selected" : ""} ${isDraftSource ? "is-wire-source" : ""} ${hasSignal ? "has-live-signal" : ""} ${invalid ? "has-circuit-error" : ""}`}
      style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: nodeHeight(node, graph.modules) }}
      onClick={(event) => { event.stopPropagation(); onSelect({ type: "node", id: node.id }); }}
      aria-label={info.title}
    >
      <header className="node-heading" onPointerDown={(event) => onDragStart(event, node)}>
        <ComponentSymbol type={node.type} icon={node.type === "constant" ? String(node.config?.value ?? info.icon) : node.type === "module" ? "MOD" : info.icon} gateType={node.config?.operation} config={node.config} size={38} className="node-component-symbol" title={info.title} />
        <span className="node-name" title={node.name}>{node.name}</span>
        <button className="node-delete" title="Retirar componente" aria-label={`Retirar ${node.name}`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDelete(node); }}>Ã—</button>
      </header>
      <div className="node-ports">
        <div className="port-column">
          {specs.inputs.map((port) => <PortRow key={port.id} node={node} port={port} direction="input" value={signals?.inputs?.[port.id]} onPort={onPort} moduleDefinitions={graph.modules} />)}
        </div>
        <div className="port-column output-column">
          {specs.outputs.map((port) => <PortRow key={port.id} node={node} port={port} direction="output" value={signals?.outputs?.[port.id]} pending={draft?.nodeId === node.id && draft?.portId === port.id} onPort={onPort} moduleDefinitions={graph.modules} />)}
        </div>
      </div>
      {BUILT_IN_TYPES.has(node.type) && <button type="button" className="node-interior-button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onOpenInterior(node); }}>Ver interior</button>}
    </article>
  );
}

function App() {
  const [graph, setGraph] = useState(initialGraph);
  const [assembly, setAssembly] = useState(DEFAULT_ASSEMBLY);
  const [pcText, setPcText] = useState(DEFAULT_PC);
  const [registerText, setRegisterText] = useState("");
  const [memoryText, setMemoryText] = useState("");
  const [program, setProgram] = useState(INITIAL_PROGRAM);
  const [runtime, setRuntime] = useState(() => initialRuntime(INITIAL_STATE));
  const [lastResult, setLastResult] = useState(null);
  const [inputsCurrent, setInputsCurrent] = useState(true);
  const [message, setMessage] = useState("Circuito cargado. Avanza un ciclo para seguir las seÃ±ales.");
  const [selected, setSelected] = useState(null);
  const [wireDraft, setWireDraft] = useState(null);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const [drag, setDrag] = useState(null);
  const [tabs, setTabs] = useState([{ id: "mips32", kind: "mips", title: "MIPS32", closable: false }]);
  const [activeTabId, setActiveTabId] = useState("mips32");
  const canvasRef = useRef(null);
  const graphRef = useRef(graph);
  const programRef = useRef(program);
  const runtimeRef = useRef(runtime);
  const inputsCurrentRef = useRef(true);
  const runStepRef = useRef(null);

  graphRef.current = graph;
  programRef.current = program;
  runtimeRef.current = runtime;

  const moduleDefinitions = Array.isArray(graph.modules) ? graph.modules : [];

  useEffect(() => {
    try {
      window.localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(moduleDefinitions));
    } catch {
      setMessage("El navegador no permitiÃ³ guardar la biblioteca de mÃ³dulos en este origen.");
    }
  }, [moduleDefinitions]);

  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => runStepRef.current?.(), 480);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    const releaseDrag = () => setDrag(null);
    window.addEventListener("pointerup", releaseDrag);
    window.addEventListener("pointercancel", releaseDrag);
    return () => {
      window.removeEventListener("pointerup", releaseDrag);
      window.removeEventListener("pointercancel", releaseDrag);
    };
  }, []);

  const selectedNode = selected?.type === "node" ? graph.nodes.find((node) => node.id === selected.id) : null;
  const selectedWire = selected?.type === "wire" ? graph.wires.find((wire) => wire.id === selected.id) : null;
  const wireSourceNode = selectedWire ? graph.nodes.find((node) => node.id === selectedWire.from) : null;
  const wireTargetNode = selectedWire ? graph.nodes.find((node) => node.id === selectedWire.to) : null;
  const selectedSignals = selectedNode ? lastResult?.nodeSignals?.[selectedNode.id] : null;
  const registerWrites = useMemo(() => runtime.registers.map((value, index) => ({ index, name: registerName(index), value })), [runtime.registers]);
  const memoryRows = useMemo(() => Object.entries(runtime.memory).map(([address, value]) => ({ address: Number(address), value })).sort((a, b) => a.address - b.address), [runtime.memory]);
  const invalidWireIds = useMemo(() => {
    const invalid = new Set();
    for (const wire of graph.wires) {
      const source = graph.nodes.find((node) => node.id === wire.from);
      const target = graph.nodes.find((node) => node.id === wire.to);
      const sourceSpecs = source ? getPortSpecs(source, moduleDefinitions) : null;
      const targetSpecs = target ? getPortSpecs(target, moduleDefinitions) : null;
      const output = sourceSpecs?.outputs?.find((port) => port.id === wire.fromPort);
      const input = targetSpecs?.inputs?.find((port) => port.id === wire.toPort);
      if (!output || !input || widthOf(source, wire.fromPort, moduleDefinitions) !== widthOf(target, wire.toPort, moduleDefinitions)) invalid.add(wire.id);
    }
    return invalid;
  }, [graph.nodes, graph.wires, moduleDefinitions]);
  const invalidNodeIds = useMemo(() => {
    const invalid = new Set();
    for (const wire of graph.wires) if (invalidWireIds.has(wire.id)) { invalid.add(wire.from); invalid.add(wire.to); }
    return invalid;
  }, [graph.wires, invalidWireIds]);

  const openTab = (tab) => {
    setTabs((current) => current.some((item) => item.id === tab.id) ? current : [...current, tab]);
    setActiveTabId(tab.id);
  };

  function openInternalView(node) {
    openTab({ id: "internal:" + node.id, kind: "internal", nodeId: node.id, title: node.name, closable: true });
  }

  function openModuleStudio(definition = null) {
    if (definition?.id) {
      const currentTab = tabs.find((tab) => tab.kind === "module" && (tab.moduleId === definition.id || tab.id === "module:" + definition.id));
      if (currentTab) {
        setActiveTabId(currentTab.id);
        return;
      }
    }
    const tabId = definition?.id
      ? "module:" + definition.id
      : "module:nuevo:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    openTab({ id: tabId, kind: "module", moduleId: definition?.id || null, title: definition?.name || "Nuevo mÃ³dulo", closable: true });
  }

  function closeTab(tabId) {
    const tab = tabs.find((item) => item.id === tabId);
    if (!tab?.closable) return;
    if (activeTabId === tabId) setActiveTabId(tabs.filter((item) => item.id !== tabId).at(-1)?.id || "mips32");
    setTabs((current) => current.filter((item) => item.id !== tabId));
  }

  function saveModuleDefinition(definition, tabId) {
    setRunning(false);
    setGraph((previous) => {
      const modules = Array.isArray(previous.modules) ? previous.modules : [];
      const exists = modules.some((item) => item.id === definition.id);
      return {
        ...previous,
        modules: exists ? modules.map((item) => item.id === definition.id ? definition : item) : [...modules, definition],
        nodes: previous.nodes.map((node) => node.type === "module" && node.config?.definitionId === definition.id ? { ...node, name: definition.name } : node),
      };
    });
    setTabs((current) => current.map((tab) => tab.id === tabId
      ? { ...tab, moduleId: definition.id, title: definition.name || "MÃ³dulo" }
      : tab));
    setLastResult(null);
    setMessage("MÃ³dulo guardado. Sus instancias usan la definiciÃ³n actualizada.");
  }

  function selectItem(nextSelection) { setSelected(nextSelection); }

  function changeInput(setter, value) {
    setter(value);
    inputsCurrentRef.current = false;
    setInputsCurrent(false);
    setRunning(false);
    setLastResult(null);
    setMessage("Hay cambios de entrada sin aplicar. AplÃ­calos para continuar.");
  }

  function updateGraphNode(id, changes) {
    setGraph((previous) => ({ ...previous, nodes: previous.nodes.map((node) => node.id === id ? { ...node, ...changes } : node) }));
  }

  function addComponent(type, definition = null) {
    setRunning(false);
    const roleByType = { pc: "pc", instructionMemory: "instructionMemory", registerFile: "registerFile", dataMemory: "dataMemory" };
    if (roleByType[type] && graph.nodes.some((node) => node.type === type)) {
      setMessage(`El circuito ya tiene ${NODE_INFO[type].title}. Retira ese bloque antes de colocar otro.`);
      return;
    }
    const count = Math.max(0, graph.nodes.length - 20);
    const node = type === "module" && definition
      ? createNode("module", 80 + (count % 4) * 300, 80 + Math.floor(count / 4) * 260, { name: definition.name, config: { definitionId: definition.id } })
      : freshNode(type, count);
    setGraph((previous) => ({
      ...previous,
      nodes: [...previous.nodes, node],
      roles: roleByType[type] ? { ...previous.roles, [roleByType[type]]: node.id } : previous.roles,
    }));
    setSelected({ type: "node", id: node.id });
    setLastResult(null);
    setMessage(`${definition?.name || NODE_INFO[type]?.title || type} aÃ±adido. Conecta sus puertos para incorporarlo a la ruta.`);
  }

  function deleteNode(node) {
    setRunning(false);
    setGraph((previous) => ({ ...previous, nodes: previous.nodes.filter((item) => item.id !== node.id), wires: previous.wires.filter((wire) => wire.from !== node.id && wire.to !== node.id) }));
    setSelected(null);
    setWireDraft(null);
    setLastResult(null);
    setMessage(`${node.name} y sus conexiones se han retirado del diseÃ±o.`);
  }

  function deleteSelectedWire() {
    if (!selectedWire) return;
    setRunning(false);
    setGraph((previous) => ({ ...previous, wires: previous.wires.filter((wire) => wire.id !== selectedWire.id) }));
    setSelected(null);
    setLastResult(null);
    setMessage("ConexiÃ³n retirada.");
  }

  function resetCircuit() {
    setRunning(false);
    setGraph({ ...createDefaultGraph(), modules: graphRef.current.modules || [] });
    setSelected(null);
    setWireDraft(null);
    setLastResult(null);
    setMessage("Datapath MIPS32 inicial restaurado.");
  }

  function onPort(node, port, direction) {
    if (direction === "output") {
      setWireDraft({ nodeId: node.id, portId: port.id });
      setSelected({ type: "node", id: node.id });
      setMessage(`Salida Â«${port.label}Â» seleccionada. Elige una entrada compatible.`);
      return;
    }
    if (!wireDraft) {
      setMessage("Primero selecciona un puerto de salida.");
      return;
    }
    const sourceNode = graph.nodes.find((item) => item.id === wireDraft.nodeId);
    if (!sourceNode) { setWireDraft(null); return; }
    if (sourceNode.id === node.id && wireDraft.portId === port.id) return;
    const outWidth = widthOf(sourceNode, wireDraft.portId, moduleDefinitions);
    const inWidth = widthOf(node, port.id, moduleDefinitions);
    if (outWidth !== inWidth) {
      setMessage(`Anchos incompatibles: ${outWidth} bits en la salida y ${inWidth} bits en la entrada.`);
      return;
    }
    const occupied = graph.wires.find((wire) => wire.to === node.id && wire.toPort === port.id);
    if (occupied) {
      setMessage(`La entrada Â«${port.label}Â» ya tiene una conexiÃ³n. RetÃ­rala antes de sustituirla.`);
      return;
    }
    const wire = newWire(sourceNode.id, wireDraft.portId, node.id, port.id);
    setRunning(false);
    setGraph((previous) => ({ ...previous, wires: [...previous.wires, wire] }));
    setWireDraft(null);
    setSelected({ type: "wire", id: wire.id });
    setLastResult(null);
    setMessage(`Conectada ${sourceNode.name}.${wireDraft.portId} â†’ ${node.name}.${port.id}.`);
  }

  function beginDrag(event, node) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelected({ type: "node", id: node.id });
    setDrag({ id: node.id, x: event.clientX, y: event.clientY, nodeX: node.x, nodeY: node.y });
  }

  function moveDrag(event) {
    if (!drag) return;
    updateGraphNode(drag.id, { x: Math.max(0, drag.nodeX + event.clientX - drag.x), y: Math.max(0, drag.nodeY + event.clientY - drag.y) });
  }

  function applyInputs() {
    setRunning(false);
    inputsCurrentRef.current = false;
    setInputsCurrent(false);
    setLastResult(null);
    try {
      const initial = parseInitialState(pcText, registerText, memoryText);
      const assembled = assembleProgram(assembly, initial.pc);
      setProgram(assembled);
      programRef.current = assembled;
      const next = initialRuntime(initial);
      setRuntime(next);
      runtimeRef.current = next;
      inputsCurrentRef.current = true;
      setInputsCurrent(true);
      setHistory([]);
      setMessage(`Programa cargado: ${assembled.instructions.length} instrucciones desde ${hex(initial.pc)}.`);
    } catch (error) {
      setMessage(error.message || "No se pudieron aplicar las entradas.");
    }
  }

  function advanceOneCycle() {
    if (!inputsCurrentRef.current) {
      setMessage("Aplica las entradas actuales antes de continuar la simulaciÃ³n.");
      return;
    }
    setRunning(false);
    const result = stepCircuit(graphRef.current, programRef.current, runtimeRef.current);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    if (result.done) {
      setMessage(result.reason);
      return;
    }
    setRuntime(result.runtime);
    runtimeRef.current = result.runtime;
    setLastResult(result);
    const changes = [];
    if (result.registerWrite) changes.push(`${registerName(result.registerWrite.register)} â† ${hex(result.registerWrite.value)}`);
    if (result.memoryWrite) changes.push(`Mem[${hex(result.memoryWrite.address)}] â† ${hex(result.memoryWrite.value)}`);
    setMessage(`Ciclo ${result.runtime.cycles}: ${result.instruction.text}${changes.length ? ` Â· ${changes.join(" Â· ")}` : " Â· sin escritura"}`);
    setHistory((previous) => [{ cycle: result.runtime.cycles, pc: result.pcBefore, instruction: result.instruction.text, registerWrite: result.registerWrite, memoryWrite: result.memoryWrite }, ...previous].slice(0, 12));
  }

  runStepRef.current = () => {
    if (!inputsCurrentRef.current) {
      setRunning(false);
      setMessage("Aplica las entradas actuales antes de continuar la simulaciÃ³n.");
      return;
    }
    const result = stepCircuit(graphRef.current, programRef.current, runtimeRef.current);
    if (result.error) {
      setRunning(false);
      setMessage(result.error);
      return;
    }
    if (result.done) {
      setRunning(false);
      setMessage(result.reason);
      return;
    }
    setRuntime(result.runtime);
    runtimeRef.current = result.runtime;
    setLastResult(result);
    const changes = [];
    if (result.registerWrite) changes.push(`${registerName(result.registerWrite.register)} â† ${hex(result.registerWrite.value)}`);
    if (result.memoryWrite) changes.push(`Mem[${hex(result.memoryWrite.address)}] â† ${hex(result.memoryWrite.value)}`);
    setMessage(`Ciclo ${result.runtime.cycles}: ${result.instruction.text}${changes.length ? ` Â· ${changes.join(" Â· ")}` : " Â· sin escritura"}`);
    setHistory((previous) => [{ cycle: result.runtime.cycles, pc: result.pcBefore, instruction: result.instruction.text, registerWrite: result.registerWrite, memoryWrite: result.memoryWrite }, ...previous].slice(0, 12));
  };

  function resetExecution() {
    setRunning(false);
    inputsCurrentRef.current = false;
    setInputsCurrent(false);
    setLastResult(null);
    try {
      const initial = parseInitialState(pcText, registerText, memoryText);
      const assembled = assembleProgram(assembly, initial.pc);
      setProgram(assembled);
      programRef.current = assembled;
      const next = initialRuntime(initial);
      setRuntime(next);
      runtimeRef.current = next;
      inputsCurrentRef.current = true;
      setInputsCurrent(true);
      setHistory([]);
      setMessage("EjecuciÃ³n reiniciada con las entradas actuales.");
    } catch (error) {
      setMessage(error.message || "No se pudo reiniciar la ejecuciÃ³n.");
    }
  }

  function canvasClick(event) {
    if (event.target === canvasRef.current || event.target.classList.contains("wire-layer")) {
      if (!wireDraft) setSelected(null);
    }
  }

  const selectedWireValue = selectedWire && lastResult ? lastResult.wireValues?.[selectedWire.id] : undefined;
  const selectedWireWidth = selectedWire && wireSourceNode ? widthOf(wireSourceNode, selectedWire.fromPort, moduleDefinitions) : 32;
  const selectedResolvedSpecs = selectedNode ? getPortSpecs(selectedNode, moduleDefinitions) || {} : {};
  const selectedSpecs = {
    inputs: Array.isArray(selectedResolvedSpecs.inputs) ? selectedResolvedSpecs.inputs : [],
    outputs: Array.isArray(selectedResolvedSpecs.outputs) ? selectedResolvedSpecs.outputs : [],
  };
  const selectedInfo = selectedNode ? NODE_INFO[selectedNode.type] || NODE_INFO.module : null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-mark"><span className="brand-chip">M32</span><div><strong>Datapath Lab</strong><span>Simulador didÃ¡ctico Â· monociclo</span></div></div>
        <div className="header-status"><span className="status-dot" /> MIPS32 Â· 32 bits <span className="header-divider" /> {program.instructions.length} instrucciones cargadas</div>
      </header>

      <section className="simulation-bar">
        <div className="sim-controls">
          <button className="control-button primary" onClick={advanceOneCycle} disabled={running || !inputsCurrent}><span>â–·|</span> Un ciclo</button>
          {running
            ? <button className="control-button pause" onClick={() => { setRunning(false); setMessage("SimulaciÃ³n pausada."); }}><span>â…¡</span> Pausar</button>
            : <button className="control-button" onClick={() => { setRunning(true); setMessage("SimulaciÃ³n en marcha."); }} disabled={!inputsCurrent}><span>â–¶</span> Ejecutar</button>}
          <button className="control-button quiet-button" onClick={resetExecution}><span>â†º</span> Reiniciar</button>
        </div>
        <div className="run-state"><div className={`run-pulse ${running ? "is-running" : ""}`} /><div><span className="eyebrow">CICLO {runtime.cycles}</span><strong>PC {hex(runtime.pc)}</strong></div></div>
        <div className="message-strip" title={message}><span className="message-icon">i</span><span>{message}</span></div>
        <button className="restore-button" onClick={resetCircuit} title="Restaurar el datapath estÃ¡ndar">Restaurar circuito</button>
      </section>

      <div className="app-tab-bar">
      <nav className="app-tabs" aria-label="PÃ¡ginas del simulador" role="tablist">
        {tabs.map((tab) => (
          <div role="presentation" className={`app-tab-item ${activeTabId === tab.id ? "is-active" : ""}`} key={tab.id}>
            <button
              type="button"
              id={`tab-${tab.id}`}
              className="app-tab"
              role="tab"
              aria-selected={activeTabId === tab.id}
              aria-controls={`panel-${tab.id}`}
              tabIndex={activeTabId === tab.id ? 0 : -1}
              onClick={() => setActiveTabId(tab.id)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                  event.preventDefault();
                  const index = tabs.findIndex((item) => item.id === tab.id);
                  const nextIndex = (index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
                  setActiveTabId(tabs[nextIndex].id);
                }
              }}
            >
              <span className="app-tab-kind" aria-hidden="true">{tab.kind === "mips" ? "M32" : tab.kind === "internal" ? "â—‡" : "MOD"}</span>
              <span className="app-tab-title">{tab.title}</span>
            </button>
            {tab.closable && <button type="button" className="app-tab-close" aria-label={`Cerrar pestaÃ±a ${tab.title}`} title="Cerrar pestaÃ±a" onClick={() => closeTab(tab.id)}>Ã—</button>}
          </div>
        ))}
      </nav>
      <button type="button" className="app-tab-new" onClick={() => openModuleStudio()} title="Crear un mÃ³dulo reutilizable">ï¼‹ Nuevo mÃ³dulo</button>
      </div>

      <div className="tab-panels">
        {tabs.map((tab) => {
          const active = activeTabId === tab.id;
          if (tab.kind === "mips") return (
            <div className="tab-panel" id={`panel-${tab.id}`} role="tabpanel" aria-labelledby={`tab-${tab.id}`} hidden={!active} key={tab.id}>
              <main className="workspace">
        <aside className="left-panel panel">
          <div className="panel-heading"><div><span className="eyebrow">DISEÃ‘O</span><h2>Componentes</h2></div><span className="count-pill">{graph.nodes.length}</span></div>
          <p className="panel-help">Elige un bloque y se aÃ±adirÃ¡ al Ã¡rea de trabajo. Arrastra desde su cabecera para moverlo.</p>
          <div className="palette-list">
            {PALETTE.map(([type, label]) => <button className="palette-button" key={type} onClick={() => addComponent(type)}><ComponentSymbol type={type} icon={NODE_INFO[type].icon} title={label} size={34} /><span>{label}</span><b>+</b></button>)}
          </div>
          <section className="custom-module-library" aria-label="MÃ³dulos guardados">
            <div className="custom-module-heading"><div><span className="eyebrow">BIBLIOTECA LOCAL</span><h3>MÃ³dulos propios</h3></div><button type="button" onClick={() => openModuleStudio()} aria-label="Crear mÃ³dulo">ï¼‹</button></div>
            {moduleDefinitions.length === 0
              ? <p className="custom-module-empty">Crea un mÃ³dulo para aÃ±adirlo aquÃ­.</p>
              : <div className="custom-module-list">{moduleDefinitions.map((definition) => <div className="custom-module-row" key={definition.id}>
                  <button type="button" className="custom-module-add" onClick={() => addComponent("module", definition)} title={`AÃ±adir ${definition.name} al datapath`}><ComponentSymbol type="module" icon="MOD" title={definition.name} size={32} /><span>{definition.name}</span><b>+</b></button>
                  <button type="button" className="custom-module-edit" onClick={() => openModuleStudio(definition)} aria-label={`Editar mÃ³dulo ${definition.name}`} title="Editar mÃ³dulo">âœŽ</button>
                </div>)}</div>}
          </section>
          <div className="wire-help"><span className="wire-help-icon">â†—</span><div><strong>Crear una conexiÃ³n</strong><p>Selecciona un punto de salida y despuÃ©s una entrada del mismo ancho.</p></div></div>
          {wireDraft && <button className="cancel-wire" onClick={() => { setWireDraft(null); setMessage("ConexiÃ³n cancelada."); }}>Cancelar conexiÃ³n</button>}
        </aside>

        <section className="canvas-panel">
          <div className="canvas-toolbar">
            <div><span className="eyebrow">RUTA DE DATOS</span><strong>Procesador MIPS32 Â· monociclo</strong></div>
            <div className="canvas-legend"><span><i className="legend-active" /> SeÃ±al activa</span><span><i className="legend-control" /> Control</span><span>Selecciona bloques para ver sus seÃ±ales</span></div>
          </div>
          <div className={`canvas-scroll ${wireDraft ? "is-connecting" : ""}`} onPointerMove={moveDrag} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)} onClick={canvasClick}>
            <div className="diagram" ref={canvasRef} onClick={canvasClick}>
              <svg className="wire-layer" width="3000" height="1220" aria-label="Conexiones del circuito">
                <defs>
                  <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" /></marker>
                  <marker id="arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#42e3b4" /></marker>
                  <marker id="arrow-control" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#f3ad62" /></marker>
                  <marker id="arrow-error" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#ef727b" /></marker>
                </defs>
                {graph.wires.map((wire) => {
                  const active = Boolean(lastResult?.activeWires?.has(wire.id));
                  const source = graph.nodes.find((node) => node.id === wire.from);
                  const target = graph.nodes.find((node) => node.id === wire.to);
                  const invalid = invalidWireIds.has(wire.id);
                  const controlSignal = source && widthOf(source, wire.fromPort, moduleDefinitions) <= 6;
                  const start = source && getPortPosition(source, "output", wire.fromPort, moduleDefinitions);
                  const end = target && getPortPosition(target, "input", wire.toPort, moduleDefinitions);
                  return <g key={wire.id} className={`${active ? "wire-active" : "wire-muted"} ${invalid ? "wire-error" : ""}`} onClick={(event) => { event.stopPropagation(); setSelected({ type: "wire", id: wire.id }); }}>
                    <path d={wirePath(graph, wire)} className="wire-hit" />
                    <path d={wirePath(graph, wire)} className={`wire-line ${active ? "active" : ""} ${active && controlSignal ? "control-signal" : ""} ${invalid ? "is-error" : ""} ${selected?.id === wire.id ? "selected" : ""}`} markerEnd={`url(#${invalid ? "arrow-error" : active ? controlSignal ? "arrow-control" : "arrow-active" : "arrow-muted"})`} />
                    {active && source && target && start && end && <text className="wire-value" x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 7}>{signalText(lastResult.wireValues[wire.id], widthOf(source, wire.fromPort, moduleDefinitions)).split(" Â· ")[0]}</text>}
                  </g>;
                })}
              </svg>
              <div className="canvas-watermark">MIPS32 <span>32-bit single cycle</span></div>
              {graph.nodes.map((node) => <DatapathNode
                key={node.id}
                node={node}
                graph={graph}
                selected={selected?.type === "node" && selected.id === node.id}
                signals={lastResult?.nodeSignals?.[node.id]}
                draft={wireDraft}
                invalid={invalidNodeIds.has(node.id)}
                onSelect={selectItem}
                onPort={onPort}
                onDragStart={beginDrag}
                onDelete={deleteNode}
                onOpenInterior={openInternalView}
              />)}
            </div>
          </div>
          <div className="canvas-footer"><span><b>{graph.wires.length}</b> conexiones</span><span>Los cambios de cableado se usan en la simulaciÃ³n</span><button onClick={deleteSelectedWire} disabled={!selectedWire}>Retirar conexiÃ³n seleccionada</button></div>
        </section>

        <aside className="right-panel panel">
          {selectedNode ? <section className="inspector-section selected-info">
            <div className="panel-heading"><div><span className="eyebrow">INFORMACIÃ“N</span><h2>{selectedNode.name}</h2></div><ComponentSymbol type={selectedNode.type} icon={selectedNode.type === "module" ? "MOD" : NODE_INFO[selectedNode.type]?.icon} gateType={selectedNode.config?.operation} config={selectedNode.config} className={`info-icon tone-${selectedInfo.color}`} size={48} title={selectedInfo.title} /></div>
            <p className="component-description">{selectedInfo.description}</p>
            <div className="instruction-note"><span>â†³</span>{selectedNode.type === "module" ? `${selectedNode.name} usa puertos declarados en su definiciÃ³n guardada.` : selectedInfo.instructions}</div>
            {BUILT_IN_TYPES.has(selectedNode.type) && <button type="button" className="open-internal-button" onClick={() => openInternalView(selectedNode)}>Ver interior del componente</button>}
            <div className="signal-section"><h3>Entradas <span>Â· valor actual</span></h3>
              {selectedSpecs.inputs.map((port) => { const width = widthOf(selectedNode, port.id, moduleDefinitions); return <div className="signal-row" key={port.id}><span className="signal-port-name">{port.label} <small>{width}b</small></span><SignalValue value={selectedSignals?.inputs?.[port.id]} width={width} /></div>; })}
              {selectedSpecs.inputs.length === 0 && <p className="empty-note">Este bloque no tiene entradas.</p>}
            </div>
            <div className="signal-section"><h3>Salidas <span>Â· valor actual</span></h3>
              {selectedSpecs.outputs.map((port) => { const width = widthOf(selectedNode, port.id, moduleDefinitions); return <div className="signal-row" key={port.id}><span className="signal-port-name">{port.label} <small>{width}b</small></span><SignalValue value={selectedSignals?.outputs?.[port.id]} width={width} /></div>; })}
              {selectedSpecs.outputs.length === 0 && <p className="empty-note">Este bloque no tiene salidas.</p>}
            </div>
            {selectedNode.type === "constant" && <label className="compact-field">Valor de la constante<input type="number" value={selectedNode.config.value} onChange={(event) => { setRunning(false); setLastResult(null); updateGraphNode(selectedNode.id, { config: { ...selectedNode.config, value: Number(event.target.value) } }); }} /></label>}
          </section> : selectedWire && wireSourceNode && wireTargetNode ? <section className="inspector-section selected-info">
            <div className="panel-heading"><div><span className="eyebrow">SEÃ‘AL</span><h2>{selectedWire.fromPort}</h2></div><span className="info-icon tone-cyan">â†”</span></div>
            <p className="component-description">Conecta <strong>{wireSourceNode.name}.{selectedWire.fromPort}</strong> con <strong>{wireTargetNode.name}.{selectedWire.toPort}</strong>.</p>
            <div className="signal-row signal-row-large"><span className="signal-port-name">Valor actual <small>{selectedWireWidth}b</small></span><SignalValue value={selectedWireValue} width={selectedWireWidth} /></div>
            <button className="danger-button" onClick={deleteSelectedWire}>Retirar esta conexiÃ³n</button>
          </section> : <section className="inspector-section welcome-info">
            <div className="empty-orbit">â—‰</div><span className="eyebrow">EXPLORA LA RUTA</span><h2>Selecciona un componente</h2><p>AquÃ­ verÃ¡s quÃ© funciÃ³n cumple y quÃ© seÃ±al recibe y entrega durante cada ciclo.</p>
          </section>}

          <section className="inspector-section input-section">
            <div className="panel-heading"><div><span className="eyebrow">ENTRADAS</span><h2>Programa y estado</h2></div></div>
            <label className="field-label">Programa MIPS <span>etiquetas con Â«:Â», comentarios con #</span><textarea className="code-input" value={assembly} spellCheck="false" onChange={(event) => changeInput(setAssembly, event.target.value)} /></label>
            <label className="field-label">PC inicial <input value={pcText} onChange={(event) => changeInput(setPcText, event.target.value)} placeholder="0x00400000" /></label>
            <label className="field-label">Registros iniciales <span>uno por lÃ­nea, por ejemplo $t0 = 7</span><textarea className="small-input" value={registerText} spellCheck="false" onChange={(event) => changeInput(setRegisterText, event.target.value)} placeholder="$t0 = 7&#10;$t1 = 5" /></label>
            <label className="field-label">Memoria de datos <span>direcciÃ³n de byte = valor</span><textarea className="small-input" value={memoryText} spellCheck="false" onChange={(event) => changeInput(setMemoryText, event.target.value)} placeholder="0x10010000 = 12" /></label>
            <button className="apply-button" onClick={applyInputs}>Aplicar entradas y reiniciar <span>â†»</span></button>
          </section>

          <section className="inspector-section runtime-section">
            <div className="panel-heading"><div><span className="eyebrow">ESTADO ACTUAL</span><h2>Registros</h2></div><span className="count-pill">32</span></div>
            <div className="register-grid">{registerWrites.map(({ index, name, value }) => <div className={`register-cell ${lastResult?.registerWrite?.register === index ? "changed" : ""}`} key={index}><span>{name}</span><b>{hex(value)}</b></div>)}</div>
            <div className="memory-heading"><h3>Memoria escrita</h3><span>{memoryRows.length} palabras</span></div>
            {memoryRows.length ? <div className="memory-table">{memoryRows.map((row) => <div className={`memory-row ${lastResult?.memoryWrite?.address === row.address ? "changed" : ""}`} key={row.address}><span>{hex(row.address)}</span><b>{hex(row.value)}</b></div>)}</div> : <p className="empty-note">No hay palabras iniciales ni escrituras todavÃ­a.</p>}
          </section>

          <section className="inspector-section history-section">
            <div className="panel-heading"><div><span className="eyebrow">RECORRIDO</span><h2>Ãšltimos ciclos</h2></div></div>
            {history.length ? <div className="history-list">{history.map((row) => <div className="history-row" key={row.cycle}><span className="cycle-number">{String(row.cycle).padStart(2, "0")}</span><div><strong>{row.instruction}</strong><small>{hex(row.pc)}{row.registerWrite ? ` Â· ${registerName(row.registerWrite.register)} = ${hex(row.registerWrite.value)}` : ""}{row.memoryWrite ? ` Â· Mem[${hex(row.memoryWrite.address)}]` : ""}</small></div></div>)}</div> : <p className="empty-note">Ejecuta el primer ciclo para ver el recorrido.</p>}
          </section>
        </aside>
              </main>
            </div>
          );
          if (tab.kind === "internal") {
            const node = graph.nodes.find((item) => item.id === tab.nodeId);
            return <div className="tab-panel" id={`panel-${tab.id}`} role="tabpanel" aria-labelledby={`tab-${tab.id}`} hidden={!active} key={tab.id}>
              {node
                ? <InternalComponentView node={node} signals={lastResult?.nodeSignals?.[node.id]} runtime={runtime} />
                : <div className="tab-empty-state"><h2>Componente retirado</h2><p>La instancia que abrÃ­a esta vista ya no estÃ¡ en el datapath.</p></div>}
            </div>;
          }
          if (tab.kind === "module") {
            const definition = moduleDefinitions.find((item) => item.id === tab.moduleId) || null;
            return <div className="tab-panel" id={`panel-${tab.id}`} role="tabpanel" aria-labelledby={`tab-${tab.id}`} hidden={!active} key={tab.id}>
              <ModuleStudio definition={definition} moduleDefinitions={moduleDefinitions} onSave={(saved) => saveModuleDefinition(saved, tab.id)} onClose={() => closeTab(tab.id)} />
            </div>;
          }
          return null;
        })}
      </div>
      <footer className="app-footer"><span>Datapath Lab</span><span>Las seÃ±ales se calculan desde las conexiones del circuito Â· Interfaz didÃ¡ctica en espaÃ±ol</span><span>32 bits</span></footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);


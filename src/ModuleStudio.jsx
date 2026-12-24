import React, { useMemo, useRef, useState } from "react";
import { ComponentSymbol } from "./ComponentSymbol.jsx";
import { createNode, getPortSpecs, newWire, validateModuleDefinition, widthOf } from "./simulator.js";

const CANVAS_MIN_WIDTH = 1240;
const CANVAS_MIN_HEIGHT = 760;
const NODE_WIDTH = 218;
const NODE_HEADER = 40;
const PORT_ROW = 25;
const GATES = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"];
const RESERVED_SIGNAL_IDS = new Set([
  "__proto__", "constructor", "prototype", "tostring", "tolocalestring", "valueof",
  "hasownproperty", "isprototypeof", "propertyisenumerable", "__definegetter__",
  "__definesetter__", "__lookupgetter__", "__lookupsetter__",
]);

const TYPE_LABELS = {
  logicGate: "Compuerta lÃ³gica",
  busSplitter: "Divisor de bus",
  busJoiner: "Reunidor de bus",
  moduleInput: "Entrada del mÃ³dulo",
  moduleOutput: "Salida del mÃ³dulo",
};

function cloneDefinition(definition, newId) {
  return {
    id: definition?.id || newId,
    name: definition?.name || "",
    inputs: (definition?.inputs || []).map((port) => ({ ...port })),
    outputs: (definition?.outputs || []).map((port) => ({ ...port })),
    nodes: (definition?.nodes || []).map((node) => ({ ...node, config: { ...(node.config || {}), ...(Array.isArray(node.config?.segments) ? { segments: node.config.segments.map((segment) => ({ ...segment })) } : {}) } })),
    wires: (definition?.wires || []).map((wire) => ({ ...wire })),
  };
}

function getEditablePortSpecs(node, moduleDefinitions) {
  const specs = getPortSpecs(node, moduleDefinitions);
  if (specs) return specs;
  if (node.type === "busSplitter" || node.type === "busJoiner") {
    const config = node.config || {};
    const width = Math.max(1, Math.min(32, Number(config.width) || 1));
    const segments = (Array.isArray(config.segments) ? config.segments : []).map((segment) => ({
      id: String(segment.id || ""),
      label: String(segment.label || segment.id || "Segmento"),
      width: Math.max(1, Math.min(32, Number(segment.width) || 1)),
    }));
    return node.type === "busSplitter"
      ? { inputs: [{ id: "value", label: "bus de entrada", width }], outputs: segments }
      : { inputs: segments, outputs: [{ id: "value", label: "bus de salida", width }] };
  }
  return { inputs: [], outputs: [] };
}

function getPortWidth(node, portId, direction, moduleDefinitions) {
  const specs = getEditablePortSpecs(node, moduleDefinitions);
  const fromEngine = widthOf(node, portId, moduleDefinitions);
  if (Number.isInteger(fromEngine)) return fromEngine;
  return (specs[direction] || []).find((port) => port.id === portId)?.width;
}

function nodeHeight(node, moduleDefinitions) {
  const specs = getEditablePortSpecs(node, moduleDefinitions);
  return NODE_HEADER + Math.max((specs.inputs || []).length, (specs.outputs || []).length, 1) * PORT_ROW + 12;
}

function portY(node, direction, portId, moduleDefinitions) {
  const ports = getEditablePortSpecs(node, moduleDefinitions)[direction] || [];
  const index = ports.findIndex((port) => port.id === portId);
  return node.y + NODE_HEADER + Math.max(0, index) * PORT_ROW + PORT_ROW / 2;
}

function endpoint(node, direction, portId, moduleDefinitions) {
  return {
    x: node.x + (direction === "outputs" ? NODE_WIDTH : 0),
    y: portY(node, direction, portId, moduleDefinitions),
  };
}

function wirePath(start, end) {
  const direction = end.x >= start.x ? 1 : -1;
  const bend = Math.max(44, Math.abs(end.x - start.x) * 0.44);
  return "M " + start.x + " " + start.y + " C " + (start.x + direction * bend) + " " + start.y + ", " + (end.x - direction * bend) + " " + end.y + ", " + end.x + " " + end.y;
}

function slugId(value) {
  let normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_");
  if (!normalized) normalized = "puerto";
  if (!/^[a-z_]/.test(normalized)) normalized = "id_" + normalized;
  if (RESERVED_SIGNAL_IDS.has(normalized)) normalized = "id_" + normalized;
  return normalized;
}

function nextPortId(direction, ports) {
  const base = direction === "input" ? "entrada" : "salida";
  let number = 1;
  while (ports.some((port) => port.id === base + number)) number += 1;
  return base + number;
}

function uniqueNode(type, x, y, extra, existingNodes) {
  let node = createNode(type, x, y, extra);
  while (existingNodes.some((item) => item.id === node.id)) node = createNode(type, x, y, extra);
  return node;
}

function uniqueWire(from, fromPort, to, toPort, existingWires) {
  let wire = newWire(from, fromPort, to, toPort);
  while (existingWires.some((item) => item.id === wire.id)) wire = newWire(from, fromPort, to, toPort);
  return wire;
}

function ModuleNode({ node, moduleDefinitions, selected, pending, wires, onSelect, onPort, onDelete, onMove }) {
  const specs = getEditablePortSpecs(node, moduleDefinitions);
  const typeLabel = TYPE_LABELS[node.type] || node.type;
  const operation = node.config?.operation;
  const icon = node.type === "logicGate" ? operation : node.type === "moduleInput" ? "IN" : node.type === "moduleOutput" ? "OUT" : node.type === "busSplitter" ? "SPLIT" : "JOIN";
  const connectedInput = (portId) => wires.some((wire) => wire.to === node.id && wire.toPort === portId);
  const outputActive = (portId) => pending?.nodeId === node.id && pending.portId === portId;

  return (
    <article
      className={"module-editor-node" + (selected ? " is-selected" : "") + (node.type === "moduleInput" || node.type === "moduleOutput" ? " is-boundary" : "")}
      style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: nodeHeight(node, moduleDefinitions) }}
      tabIndex={0}
      aria-label={typeLabel + ": " + node.name}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
      onFocus={() => onSelect(node.id)}
      onKeyDown={(event) => {
        const deltas = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] };
        if (deltas[event.key]) {
          event.preventDefault();
          onMove(node.id, deltas[event.key][0], deltas[event.key][1]);
        }
      }}
    >
      <header
        className="module-editor-node-header"
        onPointerDown={(event) => onMove("start", event, node)}
        onPointerMove={(event) => onMove("move", event, node)}
        onPointerUp={(event) => onMove("end", event, node)}
        onPointerCancel={(event) => onMove("end", event, node)}
      >
        <ComponentSymbol type={node.type} icon={String(icon || typeLabel)} gateType={operation} config={node.config} size={38} className="module-editor-symbol" />
        <span><b>{node.name}</b><small>{typeLabel}</small></span>
        <button type="button" className="module-editor-node-delete" aria-label={"Retirar " + node.name} title="Retirar nodo" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDelete(node.id); }}>Ã—</button>
      </header>
      <div className="module-editor-node-ports">
        <div className="module-editor-port-column">
          {(specs.inputs || []).map((port) => (
            <button
              type="button"
              className={"module-editor-port is-input" + (connectedInput(port.id) ? " is-connected" : "")}
              key={port.id}
              aria-label={"Entrada " + port.label + ", " + port.width + " bits" + (connectedInput(port.id) ? ", conectada" : ", sin conectar")}
              title={port.label + " Â· " + port.width + " bits"}
              onClick={(event) => { event.stopPropagation(); onPort(node, port, "inputs"); }}
            >
              <i />
              <span>{port.label}</span>
              <small>{port.width}b</small>
            </button>
          ))}
        </div>
        <div className="module-editor-port-column is-output">
          {(specs.outputs || []).map((port) => (
            <button
              type="button"
              className={"module-editor-port is-output" + (outputActive(port.id) ? " is-pending" : "")}
              key={port.id}
              aria-label={"Salida " + port.label + ", " + port.width + " bits"}
              title={port.label + " Â· " + port.width + " bits"}
              onClick={(event) => { event.stopPropagation(); onPort(node, port, "outputs"); }}
            >
              <small>{port.width}b</small>
              <span>{port.label}</span>
              <i />
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}

function InterfacePortEditor({ direction, ports, onAdd, onChange, onDelete }) {
  const title = direction === "input" ? "Entradas del mÃ³dulo" : "Salidas del mÃ³dulo";
  return (
    <section className="module-studio-section">
      <div className="module-studio-section-heading">
        <div><span className="eyebrow">INTERFAZ</span><h3>{title}</h3></div>
        <button type="button" className="module-studio-small-button" onClick={onAdd}>ï¼‹ AÃ±adir</button>
      </div>
      <p className="module-studio-help">Identificador Ãºnico y ancho entre 1 y 32 bits.</p>
      <div className="module-port-list">
        {ports.length === 0 && <p className="module-studio-empty">AÃºn no hay puertos.</p>}
        {ports.map((port, index) => (
          <fieldset className="module-port-editor" key={port._key || direction + "-" + index}>
            <legend>{direction === "input" ? "IN" : "OUT"} {index + 1}</legend>
            <label>
              Identificador
            <input value={port.id} onChange={(event) => onChange(index, "id", slugId(event.target.value))} aria-label={title + " " + (index + 1) + " identificador"} />
            </label>
            <label>
              Etiqueta
              <input value={port.label || ""} onChange={(event) => onChange(index, "label", event.target.value)} aria-label={title + " " + (index + 1) + " etiqueta"} />
            </label>
            <label className="module-port-width">
              Bits
              <input type="number" min="1" max="32" step="1" value={port.width} onChange={(event) => onChange(index, "width", Number(event.target.value))} aria-label={title + " " + (index + 1) + " bits"} />
            </label>
            <button type="button" className="module-studio-icon-button" aria-label={"Eliminar puerto " + (port.label || port.id)} onClick={() => onDelete(index)}>Ã—</button>
          </fieldset>
        ))}
      </div>
    </section>
  );
}

function SegmentEditor({ node, onChange }) {
  const segments = Array.isArray(node.config?.segments) ? node.config.segments : [];
  const updateSegment = (index, field, value) => onChange({
    ...node.config,
    segments: segments.map((segment, itemIndex) => itemIndex === index ? { ...segment, [field]: value } : segment),
  });
  const moveSegment = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= segments.length) return;
    const next = [...segments];
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...node.config, segments: next });
  };
  const addSegment = () => {
    let id = "segmento_" + (segments.length + 1);
    while (segments.some((segment) => segment.id === id)) id += "_";
    onChange({ ...node.config, segments: [...segments, { id, label: "Segmento " + (segments.length + 1), width: 1 }] });
  };
  const deleteSegment = (index) => onChange({ ...node.config, segments: segments.filter((_, itemIndex) => itemIndex !== index) });

  return (
    <>
      <label className="module-studio-label">
        Ancho total del bus
        <input type="number" min="1" max="32" step="1" value={node.config?.width ?? 32} onChange={(event) => onChange({ ...node.config, width: Number(event.target.value) })} />
      </label>
      <div className="module-segment-heading"><b>Segmentos Â· orden LSB â†’ MSB</b><button type="button" className="module-studio-small-button" onClick={addSegment}>ï¼‹ Segmento</button></div>
      {segments.map((segment, index) => (
        <div className="module-segment-editor" key={segment.id + "-" + index}>
          <span className="module-segment-order" title={"PosiciÃ³n " + (index + 1)}>{index}</span>
          <label>Id<input value={segment.id} onChange={(event) => updateSegment(index, "id", slugId(event.target.value))} /></label>
          <label>Etiqueta<input value={segment.label || ""} onChange={(event) => updateSegment(index, "label", event.target.value)} /></label>
          <label>Bits<input type="number" min="1" max="32" step="1" value={segment.width} onChange={(event) => updateSegment(index, "width", Number(event.target.value))} /></label>
          <div className="module-segment-actions">
            <button type="button" disabled={index === 0} aria-label={"Mover " + segment.label + " hacia LSB"} onClick={() => moveSegment(index, -1)}>â†‘</button>
            <button type="button" disabled={index === segments.length - 1} aria-label={"Mover " + segment.label + " hacia MSB"} onClick={() => moveSegment(index, 1)}>â†“</button>
            <button type="button" aria-label={"Eliminar segmento " + segment.label} onClick={() => deleteSegment(index)}>Ã—</button>
          </div>
        </div>
      ))}
      <p className="module-studio-help">La suma de los anchos debe coincidir con el ancho total. El primer segmento ocupa los bits menos significativos.</p>
    </>
  );
}

export function ModuleStudio({ definition, moduleDefinitions = [], onSave, onClose }) {
  const definitions = Array.isArray(moduleDefinitions)
    ? moduleDefinitions
    : moduleDefinitions instanceof Map ? [...moduleDefinitions.values()] : [];
  const newIdRef = useRef(null);
  if (!newIdRef.current) {
    let id = "modulo-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    while (definitions.some((item) => item?.id === id)) id += "x";
    newIdRef.current = id;
  }
  const newId = newIdRef.current;
  const [working, setWorking] = useState(() => cloneDefinition(definition, newId));
  const [selectedNodeId, setSelectedNodeId] = useState(working.nodes[0]?.id || null);
  const [selectedWireId, setSelectedWireId] = useState(null);
  const [pending, setPending] = useState(null);
  const [message, setMessage] = useState("AÃ±ade una interfaz, coloca nodos y conecta todos sus puertos.");
  const dragRef = useRef(null);
  const candidate = useMemo(() => ({
    ...working,
    name: working.name.trim(),
    inputs: working.inputs.map((port) => ({ id: port.id, label: port.label, width: Number(port.width) })),
    outputs: working.outputs.map((port) => ({ id: port.id, label: port.label, width: Number(port.width) })),
    nodes: working.nodes,
    wires: working.wires,
  }), [working]);
  const validation = useMemo(() => validateModuleDefinition(candidate, definitions), [candidate, definitions]);
  const selectedNode = working.nodes.find((node) => node.id === selectedNodeId) || null;
  const selectedWire = working.wires.find((wire) => wire.id === selectedWireId) || null;

  const updateWorking = (changes) => setWorking((current) => ({ ...current, ...changes }));
  const updateNode = (id, changes) => setWorking((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === id ? { ...node, ...changes } : node) }));
  const updateNodeConfig = (node, config) => updateNode(node.id, { config });
  const updateInterfacePort = (direction, index, field, value) => {
    const listKey = direction === "input" ? "inputs" : "outputs";
    const oldPort = working[listKey][index];
    const nextPorts = working[listKey].map((port, itemIndex) => itemIndex === index ? { ...port, [field]: value } : port);
    const updatedNodes = working.nodes.map((node) => {
      const boundaryType = direction === "input" ? "moduleInput" : "moduleOutput";
      if (node.type !== boundaryType || node.config?.portId !== oldPort.id) return node;
      const nextPort = nextPorts[index];
      return { ...node, name: (direction === "input" ? "Entrada Â· " : "Salida Â· ") + (nextPort.label || nextPort.id), config: { ...node.config, portId: nextPort.id, width: Number(nextPort.width), label: nextPort.label || nextPort.id } };
    });
    updateWorking({ [listKey]: nextPorts, nodes: updatedNodes });
  };

  const addInterfacePort = (direction) => {
    const listKey = direction === "input" ? "inputs" : "outputs";
    const id = nextPortId(direction, working[listKey]);
    const port = { id, label: direction === "input" ? "Entrada " + id : "Salida " + id, width: 1 };
    updateWorking({ [listKey]: [...working[listKey], port] });
  };

  const deleteInterfacePort = (direction, index) => {
    const listKey = direction === "input" ? "inputs" : "outputs";
    const removed = working[listKey][index];
    const boundaryType = direction === "input" ? "moduleInput" : "moduleOutput";
    const deletedNodes = new Set(working.nodes.filter((node) => node.type === boundaryType && node.config?.portId === removed.id).map((node) => node.id));
    updateWorking({
      [listKey]: working[listKey].filter((_, itemIndex) => itemIndex !== index),
      nodes: working.nodes.filter((node) => !deletedNodes.has(node.id)),
      wires: working.wires.filter((wire) => !deletedNodes.has(wire.from) && !deletedNodes.has(wire.to)),
    });
    if (deletedNodes.has(selectedNodeId)) setSelectedNodeId(null);
  };

  const addNode = (type, config = {}, name = null) => {
    const count = working.nodes.length;
    const x = 245 + (count % 3) * 245;
    const y = 40 + Math.floor(count / 3) * 210;
    const nodeName = name || (type === "logicGate" ? "Compuerta " + config.operation : TYPE_LABELS[type]);
    const node = uniqueNode(type, x, y, { name: nodeName, config }, working.nodes);
    setWorking((current) => ({ ...current, nodes: [...current.nodes, node] }));
    setSelectedNodeId(node.id);
    setSelectedWireId(null);
    setMessage(node.name + " aÃ±adido al Ã¡rea de diseÃ±o.");
  };

  const addBoundary = (direction, port) => {
    const type = direction === "input" ? "moduleInput" : "moduleOutput";
    const exists = working.nodes.some((node) => node.type === type && node.config?.portId === port.id);
    if (exists) {
      setMessage("Ya existe un nodo de frontera para Â«" + (port.label || port.id) + "Â».");
      return;
    }
    const boundaryCount = working.nodes.filter((node) => node.type === type).length;
    const x = direction === "input" ? 35 : 955;
    const y = 45 + boundaryCount * 110;
    const name = (direction === "input" ? "Entrada Â· " : "Salida Â· ") + (port.label || port.id);
    const node = uniqueNode(type, x, y, { name, config: { portId: port.id, width: Number(port.width), label: port.label || port.id } }, working.nodes);
    setWorking((current) => ({ ...current, nodes: [...current.nodes, node] }));
    setSelectedNodeId(node.id);
    setSelectedWireId(null);
    setMessage(name + " aÃ±adido al Ã¡rea de diseÃ±o.");
  };

  const moveNode = (mode, eventOrId, nodeOrDx, maybeDy) => {
    if (mode === "start") {
      const event = eventOrId; const node = nodeOrDx;
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      dragRef.current = { pointerId: event.pointerId, nodeId: node.id, startX: event.clientX, startY: event.clientY, x: node.x, y: node.y };
      setSelectedNodeId(node.id);
      setSelectedWireId(null);
      return;
    }
    if (mode === "move") {
      const event = eventOrId;
      const current = dragRef.current;
      if (!current || current.pointerId !== event.pointerId) return;
      const x = Math.max(0, current.x + event.clientX - current.startX);
      const y = Math.max(0, current.y + event.clientY - current.startY);
      setWorking((previous) => ({ ...previous, nodes: previous.nodes.map((node) => node.id === current.nodeId ? { ...node, x, y } : node) }));
      return;
    }
    if (mode === "end") {
      const event = eventOrId;
      if (dragRef.current?.pointerId !== event.pointerId) return;
      dragRef.current = null;
      return;
    }
    const id = mode;
    const dx = eventOrId; const dy = nodeOrDx;
    setWorking((previous) => ({ ...previous, nodes: previous.nodes.map((node) => node.id === id ? { ...node, x: Math.max(0, node.x + dx), y: Math.max(0, node.y + dy) } : node) }));
  };

  const portClick = (node, port, direction) => {
    setSelectedNodeId(node.id);
    setSelectedWireId(null);
    const width = getPortWidth(node, port.id, direction, definitions);
    if (direction === "outputs") {
      setPending({ nodeId: node.id, portId: port.id, width });
      setMessage("Salida seleccionada. Elige una entrada libre del mismo ancho.");
      return;
    }
    if (!pending) {
      setMessage("Selecciona primero una salida.");
      return;
    }
    const source = working.nodes.find((item) => item.id === pending.nodeId);
    if (!source) {
      setPending(null);
      setMessage("El origen ya no estÃ¡ en el Ã¡rea de diseÃ±o.");
      return;
    }
    const targetWidth = getPortWidth(node, port.id, "inputs", definitions);
    if (pending.nodeId === node.id && pending.portId === port.id) {
      setMessage("El origen y el destino deben ser puertos distintos.");
      return;
    }
    if (pending.width !== targetWidth) {
      setMessage("Anchos incompatibles: " + pending.width + " bits y " + targetWidth + " bits.");
      return;
    }
    if (working.wires.some((wire) => wire.to === node.id && wire.toPort === port.id)) {
      setMessage("Esta entrada ya tiene una fuente. Retira primero su conexiÃ³n actual.");
      return;
    }
    const wire = uniqueWire(source.id, pending.portId, node.id, port.id, working.wires);
    setWorking((current) => ({ ...current, wires: [...current.wires, wire] }));
    setPending(null);
    setSelectedWireId(wire.id);
    setSelectedNodeId(null);
    setMessage("Conectados " + source.name + "." + pending.portId + " y " + node.name + "." + port.id + ".");
  };

  const deleteNode = (id) => {
    const node = working.nodes.find((item) => item.id === id);
    setWorking((current) => ({ ...current, nodes: current.nodes.filter((item) => item.id !== id), wires: current.wires.filter((wire) => wire.from !== id && wire.to !== id) }));
    setSelectedNodeId(null);
    setPending((current) => current?.nodeId === id ? null : current);
    setMessage((node?.name || "Nodo") + " y sus conexiones se retiraron.");
  };

  const deleteWire = (id) => {
    setWorking((current) => ({ ...current, wires: current.wires.filter((wire) => wire.id !== id) }));
    setSelectedWireId(null);
    setMessage("ConexiÃ³n retirada.");
  };

  const updateGateOperation = (node, operation) => {
    updateNode(node.id, { ...node, config: { ...node.config, operation }, name: "Compuerta " + operation });
    if (operation === "NOT") {
      setWorking((current) => ({ ...current, wires: current.wires.filter((wire) => !(wire.to === node.id && wire.toPort === "b")) }));
    }
  };

  const updateBoundary = (node, portId) => {
    const isInput = node.type === "moduleInput";
    const ports = isInput ? working.inputs : working.outputs;
    const port = ports.find((item) => item.id === portId);
    if (!port) return;
    updateNode(node.id, { name: (isInput ? "Entrada Â· " : "Salida Â· ") + (port.label || port.id), config: { ...node.config, portId, width: Number(port.width), label: port.label || port.id } });
    setMessage("Nodo asociado a Â«" + (port.label || port.id) + "Â».");
  };

  const updateBusConfig = (node, config) => updateNodeConfig(node, config);
  const canvasWidth = Math.max(CANVAS_MIN_WIDTH, ...working.nodes.map((node) => node.x + NODE_WIDTH + 70));
  const canvasHeight = Math.max(CANVAS_MIN_HEIGHT, ...working.nodes.map((node) => node.y + nodeHeight(node, definitions) + 65));
  const wireViews = working.wires.map((wire) => {
    const source = working.nodes.find((node) => node.id === wire.from);
    const target = working.nodes.find((node) => node.id === wire.to);
    if (!source || !target) return null;
    const start = endpoint(source, "outputs", wire.fromPort, definitions);
    const end = endpoint(target, "inputs", wire.toPort, definitions);
    const width = getPortWidth(source, wire.fromPort, "outputs", definitions);
    return { ...wire, source, target, width, path: wirePath(start, end) };
  }).filter(Boolean);

  const save = () => {
    if (!validation.valid) {
      setMessage(validation.error || "No se puede guardar todavÃ­a; revisa la definiciÃ³n del mÃ³dulo.");
      return;
    }
    onSave?.(candidate);
    setMessage("DefiniciÃ³n validada y enviada para guardar.");
  };

  const renderSelected = () => {
    if (selectedWire) {
      const source = working.nodes.find((node) => node.id === selectedWire.from);
      const target = working.nodes.find((node) => node.id === selectedWire.to);
      const sourceSpec = source && getEditablePortSpecs(source, definitions).outputs.find((port) => port.id === selectedWire.fromPort);
      const targetSpec = target && getEditablePortSpecs(target, definitions).inputs.find((port) => port.id === selectedWire.toPort);
      return (
        <section className="module-studio-section module-studio-selection">
          <span className="eyebrow">CONEXIÃ“N SELECCIONADA</span>
          <h3>{(source?.name || selectedWire.from) + " â†’ " + (target?.name || selectedWire.to)}</h3>
          <p>{(sourceSpec?.label || selectedWire.fromPort) + " conecta con " + (targetSpec?.label || selectedWire.toPort) + " Â· " + getPortWidth(source, selectedWire.fromPort, "outputs", definitions) + " bits."}</p>
          <button type="button" className="module-studio-danger" onClick={() => deleteWire(selectedWire.id)}>Retirar conexiÃ³n</button>
        </section>
      );
    }
    if (!selectedNode) {
      return <section className="module-studio-section module-studio-selection"><span className="eyebrow">DISEÃ‘O</span><h3>Selecciona un nodo</h3><p>Elige un nodo o cable para revisar y editar sus propiedades.</p></section>;
    }

    return (
      <section className="module-studio-section module-studio-selection">
        <span className="eyebrow">NODO SELECCIONADO</span>
        <h3>{TYPE_LABELS[selectedNode.type]}</h3>
        <label className="module-studio-label">Nombre visible<input value={selectedNode.name || ""} onChange={(event) => updateNode(selectedNode.id, { name: event.target.value })} /></label>
        {selectedNode.type === "logicGate" && (
          <label className="module-studio-label">OperaciÃ³n
            <select value={selectedNode.config?.operation || "AND"} onChange={(event) => updateGateOperation(selectedNode, event.target.value)}>
              {GATES.map((gate) => <option key={gate} value={gate}>{gate}</option>)}
            </select>
          </label>
        )}
        {(selectedNode.type === "moduleInput" || selectedNode.type === "moduleOutput") && (() => {
          const isInput = selectedNode.type === "moduleInput";
          const ports = isInput ? working.inputs : working.outputs;
          return (
            <>
            <label className="module-studio-label">Puerto asociado
              <select value={selectedNode.config?.portId || ""} onChange={(event) => updateBoundary(selectedNode, event.target.value)}>
                {!ports.some((port) => port.id === selectedNode.config?.portId) && <option value="">Elige un puerto</option>}
                {ports.map((port) => <option key={port.id} value={port.id}>{port.label || port.id} Â· {port.width} bits</option>)}
              </select>
            </label>
            {ports.some((port) => port.id === selectedNode.config?.portId) && <button type="button" className="module-studio-small-button" onClick={() => updateBoundary(selectedNode, selectedNode.config.portId)}>Sincronizar ancho y etiqueta</button>}
            </>
          );
        })()}
        {(selectedNode.type === "busSplitter" || selectedNode.type === "busJoiner") && <SegmentEditor node={selectedNode} onChange={(config) => updateBusConfig(selectedNode, config)} />}
        <button type="button" className="module-studio-danger" onClick={() => deleteNode(selectedNode.id)}>Retirar nodo y conexiones</button>
      </section>
    );
  };

  return (
    <section className="module-studio" aria-label="Editor de mÃ³dulos reutilizables">
      <header className="module-studio-header">
        <div>
          <span className="eyebrow">MÃ“DULOS REUTILIZABLES</span>
          <h2>{definition?.id ? "Editar mÃ³dulo" : "Nuevo mÃ³dulo"}</h2>
          <p>DiseÃ±a una funciÃ³n combinacional con una interfaz explÃ­cita.</p>
        </div>
        <div className="module-studio-header-actions">
          {onClose && <button type="button" className="module-studio-secondary" onClick={onClose}>Cerrar</button>}
          <button type="button" className="module-studio-save" onClick={save} disabled={!validation.valid}>Guardar mÃ³dulo</button>
        </div>
      </header>
      <div className="module-studio-main">
        <aside className="module-studio-sidebar">
          <section className="module-studio-section">
            <span className="eyebrow">DEFINICIÃ“N</span>
            <label className="module-studio-label">Nombre del mÃ³dulo
              <input value={working.name} onChange={(event) => updateWorking({ name: event.target.value })} placeholder="p. ej., Comparador de igualdad" />
            </label>
          </section>
          <InterfacePortEditor
            direction="input"
            ports={working.inputs}
            onAdd={() => addInterfacePort("input")}
            onChange={(index, field, value) => updateInterfacePort("input", index, field, value)}
            onDelete={(index) => deleteInterfacePort("input", index)}
          />
          <InterfacePortEditor
            direction="output"
            ports={working.outputs}
            onAdd={() => addInterfacePort("output")}
            onChange={(index, field, value) => updateInterfacePort("output", index, field, value)}
            onDelete={(index) => deleteInterfacePort("output", index)}
          />
          <section className="module-studio-section module-studio-palette">
            <span className="eyebrow">BARRA DE COMPONENTES</span>
            <h3>LÃ³gica disponible</h3>
            <div className="module-gate-palette">
              {GATES.map((gate) => (
                <button type="button" key={gate} onClick={() => addNode("logicGate", { operation: gate })} aria-label={"AÃ±adir compuerta " + gate}>
                  <ComponentSymbol type="logicGate" icon={gate} gateType={gate} size={38} />
                  <span>{gate}</span>
                </button>
              ))}
            </div>
            <button type="button" className="module-studio-palette-button" onClick={() => addNode("busSplitter", { width: 32, segments: [{ id: "low", label: "Bits bajos", width: 16 }, { id: "high", label: "Bits altos", width: 16 }] })}>
              <ComponentSymbol type="busSplitter" icon="SPLIT" size={39} /><span>Divisor de bus</span>
            </button>
            <button type="button" className="module-studio-palette-button" onClick={() => addNode("busJoiner", { width: 32, segments: [{ id: "low", label: "Bits bajos", width: 16 }, { id: "high", label: "Bits altos", width: 16 }] })}>
              <ComponentSymbol type="busJoiner" icon="JOIN" size={39} /><span>Reunidor de bus</span>
            </button>
            <div className="module-boundary-palette">
              <h4>Nodos de frontera</h4>
              {working.inputs.map((port) => {
                const exists = working.nodes.some((node) => node.type === "moduleInput" && node.config?.portId === port.id);
                return <button type="button" key={"in-" + port.id} disabled={exists} onClick={() => addBoundary("input", port)}>ï¼‹ Entrada Â· {port.label || port.id}</button>;
              })}
              {working.outputs.map((port) => {
                const exists = working.nodes.some((node) => node.type === "moduleOutput" && node.config?.portId === port.id);
                return <button type="button" key={"out-" + port.id} disabled={exists} onClick={() => addBoundary("output", port)}>ï¼‹ Salida Â· {port.label || port.id}</button>;
              })}
              {working.inputs.length + working.outputs.length === 0 && <p>Declara puertos para aÃ±adir sus nodos de frontera.</p>}
            </div>
          </section>
        </aside>
        <div className="module-studio-workspace">
          <section className="module-studio-canvas-panel">
            <div className="module-studio-canvas-heading">
              <div><span className="eyebrow">ÃREA DE DISEÃ‘O</span><h3>{working.name || "MÃ³dulo sin nombre"}</h3></div>
              <p>Selecciona una salida y luego una entrada compatible. Usa las flechas al enfocar un nodo para moverlo.</p>
            </div>
            <p className={"module-studio-status" + (validation.valid ? " is-valid" : " is-invalid")} role="status" aria-live="polite">
              <span aria-hidden="true">{validation.valid ? "âœ“" : "!"}</span>
              {message}
            </p>
            {!validation.valid && <p className="module-studio-validation" role="note">Para guardar: {validation.error}</p>}
            {pending && <p className="module-studio-pending">Origen: {working.nodes.find((node) => node.id === pending.nodeId)?.name}.{pending.portId} Â· {pending.width} bits. Elige una entrada del mismo ancho.</p>}
            <div className="module-studio-canvas-scroll">
              <div className="module-studio-canvas" style={{ width: canvasWidth, height: canvasHeight }} aria-label="Lienzo del mÃ³dulo">
                <svg className="module-studio-wires" width={canvasWidth} height={canvasHeight} aria-label="Conexiones del mÃ³dulo">
                  {wireViews.map((wire) => (
                    <g
                      key={wire.id}
                      className={"module-studio-wire" + (selectedWireId === wire.id ? " is-selected" : "")}
                      role="button"
                      tabIndex="0"
                      aria-label={wire.source.name + "." + wire.fromPort + " conecta con " + wire.target.name + "." + wire.toPort + ", " + wire.width + " bits"}
                      onClick={() => { setSelectedWireId(wire.id); setSelectedNodeId(null); }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedWireId(wire.id);
                          setSelectedNodeId(null);
                        }
                      }}
                    >
                      <title>{wire.source.name + "." + wire.fromPort + " â†’ " + wire.target.name + "." + wire.toPort}</title>
                      <path className="module-studio-wire-visible" d={wire.path} />
                      <path className="module-studio-wire-hit" d={wire.path} />
                    </g>
                  ))}
                </svg>
                {working.nodes.map((node) => (
                  <ModuleNode
                    key={node.id}
                    node={node}
                    moduleDefinitions={definitions}
                    selected={selectedNodeId === node.id}
                    pending={pending}
                    wires={working.wires}
                    onSelect={(id) => { setSelectedNodeId(id); setSelectedWireId(null); }}
                    onPort={portClick}
                    onDelete={deleteNode}
                    onMove={moveNode}
                  />
                ))}
                {working.nodes.length === 0 && <div className="module-studio-empty-canvas">Declara la interfaz y aÃ±ade nodos para comenzar.</div>}
              </div>
            </div>
          </section>
          <aside className="module-studio-inspector" aria-label="Propiedades del elemento seleccionado">
            {renderSelected()}
            <section className="module-studio-section module-studio-checklist">
              <span className="eyebrow">VALIDACIÃ“N DEL MOTOR</span>
              <p className={validation.valid ? "is-valid" : "is-invalid"}>{validation.valid ? "DefiniciÃ³n vÃ¡lida. Lista para guardar." : validation.error}</p>
              <small>Se revisan interfaces, nodos de frontera, anchos, conexiones, ciclos y dependencias.</small>
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
}

export default ModuleStudio;


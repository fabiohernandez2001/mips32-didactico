import React, { useEffect, useMemo, useState } from "react";
import { ComponentSymbol } from "./ComponentSymbol.jsx";
import { NODE_INFO, signalText } from "./simulator.js";
import {
  evaluateComponentInternal, formatInternalSignal, getComponentBoundary,
  getComponentInternalDefinition, getComponentStateRows, getInternalDetails,
} from "./componentInternals.js";

const BOUNDARY_X = 14;
const BOUNDARY_WIDTH = 184;
const BOUNDARY_TOP = 20;
const BOUNDARY_HEAD = 38;
const BOUNDARY_ROW = 30;
const ELEMENT_HEAD = 43;
const ELEMENT_ROW = 22;
const EMPTY_SIGNAL = "sin seÃ±al";

function widthValue(width, node) {
  return width === "config" ? Number(node?.config?.width || 32) : width;
}

function signalValue(value, width) {
  return value === null || value === undefined ? EMPTY_SIGNAL : formatInternalSignal(value, width);
}

function endpointParts(endpoint) {
  const splitAt = endpoint.lastIndexOf(".");
  return splitAt < 0
    ? { boundary: endpoint, elementId: null, portId: null }
    : { boundary: null, elementId: endpoint.slice(0, splitAt), portId: endpoint.slice(splitAt + 1) };
}

function getPortLabel(elements, endpoint, boundary) {
  const parts = endpointParts(endpoint);
  if (parts.boundary) {
    const isInput = parts.boundary.startsWith("in:");
    const direction = isInput ? "inputs" : "outputs";
    const portId = parts.boundary.slice(isInput ? 3 : 4);
    return boundary[direction].find((port) => port.id === portId)?.label || portId;
  }
  const element = elements.find((item) => item.id === parts.elementId);
  const port = [...(element?.inputs || []), ...(element?.outputs || [])].find((item) => item.id === parts.portId);
  return (element?.name || parts.elementId) + " Â· " + (port?.label || parts.portId);
}

function InternalElement({ item, values, selected, onSelect, node }) {
  const signals = values.elementSignals[item.id] || { inputs: {}, outputs: {} };
  const hasSignal = [...Object.values(signals.inputs), ...Object.values(signals.outputs)].some((value) => value !== null && value !== undefined);
  const icon = item.icon || "BLOQ";
  const height = ELEMENT_HEAD + Math.max(item.inputs.length, item.outputs.length, 1) * ELEMENT_ROW + 12;
  const symbolType = item.symbolType || "internalBlock";
  const detail = { kind: "element", id: item.id, element: item, nodeId: node.id };

  return (
    <button
      type="button"
      className={"internal-element" + (selected ? " is-selected" : "") + (hasSignal ? " is-active" : "")}
      style={{ left: item.x, top: item.y, width: item.width || 190, height }}
      onClick={() => onSelect(detail)}
      aria-label={item.name + (hasSignal ? ", recibe seÃ±ales" : ", sin seÃ±al disponible")}
    >
      <span className="internal-element-heading">
        <ComponentSymbol
          type={symbolType}
          icon={symbolType === "constant" ? String(node.config?.value ?? icon) : icon}
          gateType={item.gateType}
          config={node.config}
          title={item.name}
          size={48}
          className="internal-element-symbol"
        />
        <span className="internal-element-name">{item.name}</span>
      </span>
      <span className="internal-element-ports">
        <span className="internal-element-port-column">
          {item.inputs.map((port) => (
            <span className="internal-element-port" key={port.id}>
              <span className="internal-element-port-label">{port.label}</span>
              <small>{widthValue(port.width, node)}b</small>
              <b className={signals.inputs[port.id] == null ? "is-empty" : ""}>{signalValue(signals.inputs[port.id], widthValue(port.width, node))}</b>
            </span>
          ))}
        </span>
        <span className="internal-element-port-column is-output">
          {item.outputs.map((port) => (
            <span className="internal-element-port" key={port.id}>
              <span className="internal-element-port-label">{port.label}</span>
              <small>{widthValue(port.width, node)}b</small>
              <b className={signals.outputs[port.id] == null ? "is-empty" : ""}>{signalValue(signals.outputs[port.id], widthValue(port.width, node))}</b>
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

function BoundaryCard({ direction, ports, selected, onSelect, x }) {
  const title = direction === "input" ? "Puertos de entrada" : "Puertos de salida";
  const side = direction === "input" ? "left" : "right";
  return (
    <section
      className={"internal-boundary internal-boundary-" + direction}
      style={{ left: x, top: BOUNDARY_TOP, width: BOUNDARY_WIDTH, minHeight: BOUNDARY_HEAD + ports.length * BOUNDARY_ROW + 12 }}
      aria-label={title}
    >
      <h3>{title}</h3>
      <div className="internal-boundary-ports">
        {ports.map((port) => {
          const key = direction + ":" + port.id;
          const active = port.value !== null && port.value !== undefined;
          return (
            <button
              type="button"
              className={"internal-boundary-port" + (selected?.kind === "boundary" && selected.id === key ? " is-selected" : "") + (active ? " has-value" : "")}
              key={port.id}
              onClick={() => onSelect({ kind: "boundary", id: key, direction, port })}
              aria-label={title + ": " + port.label + ", " + port.width + " bits, " + signalValue(port.value, port.width)}
            >
              <span className="internal-boundary-port-label">{port.label}</span>
              <small>{port.width}b</small>
              <b>{signalValue(port.value, port.width)}</b>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function InternalCanvas({ node, model, boundary, values, selection, onSelect }) {
  const width = model.definition.width + 180;
  const rightX = width - BOUNDARY_WIDTH - BOUNDARY_X;
  const getPosition = (endpoint, side) => {
    const parts = endpointParts(endpoint);
    if (parts.boundary) {
      const isInput = parts.boundary.startsWith("in:");
      const portId = parts.boundary.slice(isInput ? 3 : 4);
      const ports = isInput ? boundary.inputs : boundary.outputs;
      const index = ports.findIndex((port) => port.id === portId);
      const y = BOUNDARY_TOP + BOUNDARY_HEAD + Math.max(0, index) * BOUNDARY_ROW + BOUNDARY_ROW / 2;
      return { x: isInput ? BOUNDARY_X + BOUNDARY_WIDTH : rightX, y };
    }
    const item = model.definition.elements.find((element) => element.id === parts.elementId);
    if (!item) return { x: 0, y: 0 };
    const isInput = side === "to";
    const ports = isInput ? item.inputs : item.outputs;
    const index = ports.findIndex((port) => port.id === parts.portId);
    const y = item.y + ELEMENT_HEAD + Math.max(0, index) * ELEMENT_ROW + ELEMENT_ROW / 2;
    return { x: item.x + (isInput ? 0 : item.width || 190), y };
  };
  const linkName = (link) => getPortLabel(model.definition.elements, link.from, boundary) + " â†’ " + getPortLabel(model.definition.elements, link.to, boundary);
  const paths = values.links.map((link) => {
    const start = getPosition(link.from, "from");
    const end = getPosition(link.to, "to");
    const bend = Math.max(28, (end.x - start.x) * 0.45);
    const d = "M " + start.x + " " + start.y + " C " + (start.x + bend) + " " + start.y + ", " + (end.x - bend) + " " + end.y + ", " + end.x + " " + end.y;
    return { ...link, start, end, d, name: linkName(link) };
  });

  return (
    <div className="internal-canvas-scroll">
      <div className="internal-canvas" style={{ width, height: model.definition.height }} aria-label={"Esquema interno de " + node.name}>
        <svg className="internal-wire-layer" width={width} height={model.definition.height} aria-label="Conexiones internas">
          {paths.map((link) => (
            <g
              key={link.id}
              className={"internal-wire" + (link.value == null ? "" : " has-value") + (selection?.kind === "wire" && selection.id === link.id ? " is-selected" : "")}
              role="button"
              tabIndex="0"
              aria-label={link.name + ", " + link.width + " bits, " + signalValue(link.value, link.width)}
              onClick={() => onSelect({ kind: "wire", id: link.id, link })}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect({ kind: "wire", id: link.id, link });
                }
              }}
            >
              <title>{link.name}</title>
              <path d={link.d} className="internal-wire-visible" />
              <path d={link.d} className="internal-wire-hit" />
              {link.value != null && <text x={(link.start.x + link.end.x) / 2} y={(link.start.y + link.end.y) / 2 - 5}>{signalText(link.value, link.width)}</text>}
            </g>
          ))}
        </svg>
        <BoundaryCard direction="input" ports={boundary.inputs} x={BOUNDARY_X} selected={selection} onSelect={onSelect} />
        <BoundaryCard direction="output" ports={boundary.outputs} x={rightX} selected={selection} onSelect={onSelect} />
        {model.definition.elements.map((item) => (
          <InternalElement
            key={item.id}
            item={item}
            values={values}
            node={node}
            selected={selection?.kind === "element" && selection.id === item.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function PortSignalList({ title, ports }) {
  if (!ports.length) return null;
  return (
    <section className="internal-port-signal-section">
      <h4>{title}</h4>
      <div className="internal-port-signal-list">
        {ports.map((port) => (
          <div className="internal-port-signal-row" key={port.id}>
            <span>{port.label}</span>
            <small>{port.width} bits</small>
            <b className={port.value == null ? "is-empty" : ""}>{signalValue(port.value, port.width)}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function StateRows({ rows }) {
  if (!rows.length) return <p className="internal-no-state">TodavÃ­a no hay celdas de estado disponibles.</p>;
  return (
    <div className="internal-state-table">
      {rows.map((row) => (
        <div className="internal-state-row" key={row.label}>
          <span>{row.label}</span>
          <b className={row.value == null ? "is-empty" : ""}>{signalValue(row.value, row.width)}</b>
        </div>
      ))}
    </div>
  );
}

function SelectionDetails({ node, selection, values, runtime, signals }) {
  const item = selection?.kind === "element" ? values.definition.elements.find((element) => element.id === selection.id) : null;
  const itemSignals = item ? values.elementSignals[item.id] : null;
  const boundaryPort = selection?.kind === "boundary" ? selection.port : null;
  const link = selection?.kind === "wire" ? values.links.find((wire) => wire.id === selection.id) : null;
  if (link) {
    const boundary = getComponentBoundary(node, signals);
    const label = getPortLabel(values.definition.elements, link.from, boundary) + " â†’ " + getPortLabel(values.definition.elements, link.to, boundary);
    return (
      <div className="internal-selection-detail">
        <span className="eyebrow">CONEXIÃ“N INTERNA</span>
        <h3>{label}</h3>
        <p>Transporta una seÃ±al desde su origen hacia el puerto de destino.</p>
        <PortSignalList title="SeÃ±al" ports={[{ id: link.id, label: link.name, width: link.width, value: link.value }]} />
      </div>
    );
  }
  if (boundaryPort) {
    return (
      <div className="internal-selection-detail">
        <span className="eyebrow">PUERTO DE FRONTERA</span>
        <h3>{boundaryPort.label}</h3>
        <p>Este puerto corresponde al {selection.direction === "input" ? "ingreso al" : "egreso del"} componente completo.</p>
        <PortSignalList title={selection.direction === "input" ? "Entrada externa" : "Salida externa"} ports={[boundaryPort]} />
      </div>
    );
  }
  if (!item) return null;
  const stateRows = getInternalDetails(item, itemSignals, node, runtime);
  const arrayRows = item.detailKind === "registers" || item.detailKind === "memory"
    ? getComponentStateRows(item.detailKind, runtime, node, signals)
    : item.detailKind === "instruction" || item.detailKind === "constant"
      ? getComponentStateRows(item.detailKind, runtime, node, signals)
      : [];
  const inputPorts = item.inputs.map((port) => ({ ...port, value: itemSignals?.inputs?.[port.id] ?? null }));
  const outputPorts = item.outputs.map((port) => ({ ...port, value: itemSignals?.outputs?.[port.id] ?? null }));

  return (
    <div className="internal-selection-detail">
      <span className="eyebrow">SUBCOMPONENTE</span>
      <h3>{item.name}</h3>
      <p>{item.purpose}</p>
      {item.detail && <p className="internal-detail-note">{item.detail}</p>}
      <PortSignalList title="Entradas" ports={inputPorts} />
      <PortSignalList title="Salidas" ports={outputPorts} />
      {stateRows.length > 0 && (
        <section className="internal-port-signal-section">
          <h4>Valores derivados de las entradas</h4>
          <StateRows rows={stateRows} />
        </section>
      )}
      {item.detailKind && (
        <section className="internal-port-signal-section">
          <h4>{item.detailKind === "registers" ? "Celdas del banco" : item.detailKind === "memory" ? "Palabras de memoria" : "Estado asociado"}</h4>
          <StateRows rows={arrayRows} />
        </section>
      )}
    </div>
  );
}

export function InternalComponentView({ node, signals, runtime, onSelect }) {
  const definition = getComponentInternalDefinition(node);
  const values = useMemo(() => evaluateComponentInternal(node, signals, runtime), [node, signals, runtime]);
  const boundary = useMemo(() => getComponentBoundary(node, signals), [node, signals]);
  const [selection, setSelection] = useState(() => definition?.elements?.[0] ? { kind: "element", id: definition.elements[0].id } : null);
  const nodeInfo = NODE_INFO[node?.type] || {};

  useEffect(() => {
    setSelection(definition?.elements?.[0] ? { kind: "element", id: definition.elements[0].id } : null);
  }, [node?.id, node?.type]);

  const select = (next) => {
    setSelection(next);
    onSelect?.(next);
  };
  if (!definition || !values) return <section className="internal-component-view"><p>Este tipo de componente no tiene una vista interna disponible.</p></section>;

  return (
    <section className="internal-component-view" aria-label={"Vista interna de " + (node.name || definition.title)}>
      <header className="internal-view-header">
        <div>
          <span className="eyebrow">VISTA INTERNA Â· ESQUEMA FUNCIONAL</span>
          <h2>{node.name || definition.title}</h2>
          <p>{definition.purpose}</p>
          {nodeInfo.instructions && <p className="internal-view-instructions">{nodeInfo.instructions}</p>}
        </div>
        <span className={"info-icon tone-" + (nodeInfo.color || "slate")}>
          <ComponentSymbol type={node.type} icon={node.type === "constant" ? String(node.config?.value ?? nodeInfo.icon) : nodeInfo.icon || node.type} config={node.config} title={nodeInfo.title || node.type} size={52} />
        </span>
      </header>
      <div className="internal-frontier">
        <PortSignalList title="Frontera Â· entradas" ports={boundary.inputs} />
        <PortSignalList title="Frontera Â· salidas" ports={boundary.outputs} />
      </div>
      <p className="internal-view-honesty">Esquema lÃ³gico para aprendizaje; resume una implementaciÃ³n funcional y no representa transistores ni una Ãºnica implementaciÃ³n fÃ­sica posible. Los valores â€œsin seÃ±alâ€ indican que el ciclo no entregÃ³ un dato disponible.</p>
      <div className="internal-view-layout">
        <section className="internal-diagram-panel" aria-label="Diagrama interno seleccionable">
          <div className="internal-diagram-heading">
            <div><span className="eyebrow">CIRCUITO</span><h3>DescomposiciÃ³n funcional</h3></div>
            <span className="internal-diagram-legend"><i className="internal-legend-live" /> seÃ±al disponible</span>
          </div>
          <InternalCanvas node={node} model={values} boundary={boundary} values={values} selection={selection} onSelect={select} />
        </section>
        <aside className="internal-inspector" aria-live="polite" aria-label="InformaciÃ³n del elemento interno seleccionado">
          <SelectionDetails node={node} selection={selection} values={values} runtime={runtime} signals={signals} />
        </aside>
      </div>
    </section>
  );
}

export default InternalComponentView;


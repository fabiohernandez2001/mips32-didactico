import React from "react";

const COMPONENT_NAMES = {
  pc: "Contador de programa",
  instructionMemory: "Memoria de instrucciones",
  fields: "Campos de instrucciÃ³n",
  registerFile: "Banco de registros",
  control: "Unidad de control",
  aluControl: "Control de la ALU",
  mux2: "Multiplexor de dos entradas",
  adder: "Sumador",
  signExtend: "ExtensiÃ³n de signo",
  shiftLeft2: "Desplazador de dos bits",
  alu: "Unidad aritmÃ©tico-lÃ³gica",
  branchAnd: "Compuerta AND de rama",
  jumpTarget: "Formador de destino de salto",
  dataMemory: "Memoria de datos",
  constant: "Constante",
  logicGate: "Compuerta lÃ³gica",
  busSplit: "Separador de bus",
  busJoin: "UniÃ³n de bus",
  busSplitter: "Separador de bus",
  busJoiner: "UniÃ³n de bus",
};

const GATE_NAMES = {
  AND: "AND",
  OR: "OR",
  NOT: "NOT",
  NAND: "NAND",
  NOR: "NOR",
  XOR: "XOR",
  XNOR: "XNOR",
};

function GateShape({ gate }) {
  const inverse = gate === "NAND" || gate === "NOR" || gate === "XNOR" || gate === "NOT";
  const isAnd = gate === "AND" || gate === "NAND";
  const isOr = gate === "OR" || gate === "NOR";
  const isXor = gate === "XOR" || gate === "XNOR";
  const andOutputStart = inverse ? 81 : 71;
  const orOutputStart = inverse ? 88 : 79;

  if (gate === "NOT") {
    return <><path d="M29 12 71 36 29 60Z" /><circle cx="76" cy="36" r="5" /><path d="M4 36H29M81 36H96" /></>;
  }
  if (isAnd) {
    return <><path d="M29 12H47A24 24 0 0 1 47 60H29Z" /><path d={`M4 25H29M4 47H29M${andOutputStart} 36H96`} />{inverse && <circle cx="76" cy="36" r="5" />}</>;
  }
  if (isOr || isXor) {
    return <>
      {isXor && <path d="M22 12Q42 36 22 60" />}
      <path d="M29 12Q43 36 29 60Q58 57 79 36Q58 15 29 12Z" />
      <path d={`M4 25H36M4 47H36M${orOutputStart} 36H96`} />
      {inverse && <circle cx="83" cy="36" r="5" />}
    </>;
  }
  return <><path d="M30 12H47A24 24 0 0 1 47 60H30Z" /><path d="M4 25H30M4 47H30M71 36H96" /></>;
}

function SymbolDrawing({ type, icon, gate }) {
  switch (type) {
    case "pc":
      return <><rect x="27" y="12" width="48" height="48" rx="4" /><path d="M5 27H27M5 45H27M75 36H96" /><path d="M34 18V54M41 18V54" /><text x="58" y="33" className="component-symbol__text">PC</text><text x="58" y="45" className="component-symbol__tiny">D/Q</text></>;
    case "instructionMemory":
      return <><rect x="23" y="9" width="58" height="54" rx="4" /><path d="M4 22H23M81 50H96M35 24H69M35 35H69M35 46H69" /><text x="52" y="18" textAnchor="middle" className="component-symbol__tiny">ROM</text><path d="M28 19V53M76 19V53" /></>;
    case "fields":
      return <><rect x="19" y="12" width="62" height="48" rx="3" /><path d="M19 24H81M19 36H81M19 48H81M4 36H19M81 36H96" /><text x="50" y="21" textAnchor="middle" className="component-symbol__tiny">OP</text><text x="50" y="33" textAnchor="middle" className="component-symbol__tiny">RS Â· RT</text><text x="50" y="45" textAnchor="middle" className="component-symbol__tiny">RD Â· FUNCT</text><text x="50" y="57" textAnchor="middle" className="component-symbol__tiny">INM Â· J</text></>;
    case "registerFile":
      return <><rect x="24" y="8" width="56" height="56" rx="3" /><path d="M4 20H24M4 32H24M4 44H24M4 56H24M80 24H96M80 48H96" /><path d="M34 16H70M34 28H70M34 40H70M34 52H70" /><text x="52" y="25" textAnchor="middle" className="component-symbol__tiny">rs</text><text x="52" y="37" textAnchor="middle" className="component-symbol__tiny">rt</text><text x="52" y="49" textAnchor="middle" className="component-symbol__tiny">rd</text><path d="M9 54 13 58 18 51" /></>;
    case "control":
      return <><path d="M26 9H74L81 18V54L74 63H26L19 54V18Z" /><path d="M4 24H19M4 48H19M81 19H96M81 28H96M81 37H96M81 46H96M81 55H96" /><text x="50" y="32" textAnchor="middle" className="component-symbol__text">CTRL</text><text x="50" y="44" textAnchor="middle" className="component-symbol__tiny">opcode</text></>;
    case "aluControl":
      return <><rect x="23" y="11" width="58" height="50" rx="4" /><path d="M4 24H23M4 48H23M81 36H96" /><text x="52" y="31" textAnchor="middle" className="component-symbol__text">ALU</text><text x="52" y="45" textAnchor="middle" className="component-symbol__tiny">OP + FUNCT</text></>;
    case "mux2":
      return <><path d="M28 10H75L66 62H28Z" /><path d="M4 23H28M4 49H28M66 36H96M15 65V49" /><text x="49" y="28" textAnchor="middle" className="component-symbol__text">0</text><text x="49" y="47" textAnchor="middle" className="component-symbol__text">1</text><text x="15" y="70" textAnchor="middle" className="component-symbol__tiny">SEL</text></>;
    case "adder":
      return <><rect x="27" y="11" width="48" height="50" rx="4" /><path d="M4 24H27M4 48H27M75 36H96" /><path d="M43 23V49M34 36H52" /></>;
    case "signExtend":
      return <><path d="M16 15H45L84 27V45L45 57H16Z" /><path d="M4 25H16M4 47H16M84 36H96" /><text x="34" y="39" textAnchor="middle" className="component-symbol__text">16</text><text x="64" y="39" textAnchor="middle" className="component-symbol__text">32</text><path d="M48 21V51" strokeDasharray="3 3" /></>;
    case "shiftLeft2":
      return <><rect x="23" y="11" width="58" height="50" rx="4" /><path d="M4 36H23M81 36H96" /><text x="52" y="34" textAnchor="middle" className="component-symbol__text">&lt;&lt; 2</text><text x="52" y="47" textAnchor="middle" className="component-symbol__tiny">alineaciÃ³n</text></>;
    case "alu":
      return <><path d="M24 9H76L68 28Q78 36 68 44L76 63H24L32 44Q22 36 32 28Z" /><path d="M4 22H29M4 50H29M76 36H96" /><text x="50" y="34" textAnchor="middle" className="component-symbol__text">ALU</text><text x="50" y="47" textAnchor="middle" className="component-symbol__tiny">A Â· B Â· F</text></>;
    case "branchAnd":
      return <><path d="M29 12H47A24 24 0 0 1 47 60H29Z" /><path d="M4 25H29M4 47H29M71 36H96" /><text x="48" y="40" textAnchor="middle" className="component-symbol__tiny">AND</text></>;
    case "jumpTarget":
      return <><rect x="22" y="10" width="59" height="52" rx="3" /><path d="M4 24H22M4 48H22M81 36H96" /><path d="M31 23H69M31 34H69M31 45H69M31 56H69" /><text x="50" y="21" textAnchor="middle" className="component-symbol__tiny">PC+4[31:28]</text><text x="50" y="32" textAnchor="middle" className="component-symbol__tiny">INDEX[25:0]</text><text x="50" y="43" textAnchor="middle" className="component-symbol__tiny">00</text><text x="50" y="57" textAnchor="middle" className="component-symbol__tiny">J</text></>;
    case "dataMemory":
      return <><rect x="23" y="8" width="58" height="56" rx="3" /><path d="M4 20H23M4 48H23M81 28H96M81 52H96" /><path d="M32 20H72M32 32H72M32 44H72M32 56H72" /><text x="52" y="17" textAnchor="middle" className="component-symbol__tiny">RAM</text><text x="52" y="30" textAnchor="middle" className="component-symbol__tiny">ADDR</text><text x="52" y="42" textAnchor="middle" className="component-symbol__tiny">DATA</text></>;
    case "constant":
      return <><path d="M4 36H26M74 36H96" /><circle cx="50" cy="36" r="24" /><text x="50" y="41" textAnchor="middle" className="component-symbol__text">{icon || "4"}</text></>;
    case "logicGate":
      return <GateShape gate={gate} />;
    case "busSplit":
    case "busSplitter":
      return <><path d="M4 36H44" className="component-symbol__bus" /><path d="M44 36 84 12M44 36 84 28M44 36 84 44M44 36 84 60" /><path d="M84 12H96M84 28H96M84 44H96M84 60H96" /><text x="24" y="29" textAnchor="middle" className="component-symbol__tiny">32</text><path d="M44 27V45" /></>;
    case "busJoin":
    case "busJoiner":
      return <><path d="M4 12H17L57 36M4 28H17L57 36M4 44H17L57 36M4 60H17L57 36" /><path d="M57 36H96" className="component-symbol__bus" /><text x="78" y="28" textAnchor="middle" className="component-symbol__tiny">32</text><path d="M57 27V45" /></>;
    default:
      return <><rect x="23" y="10" width="58" height="52" rx="5" /><text x="52" y="41" textAnchor="middle" className="component-symbol__text">{icon || "?"}</text></>;
  }
}

/** Schematic, accessible SVG symbol for MIPS and helper components. */
export function ComponentSymbol({
  type,
  icon,
  gateType,
  config,
  size = 36,
  className = "",
  title,
}) {
  const selectedGate = String(gateType ?? config?.gateType ?? config?.operation ?? icon ?? "AND").toUpperCase();
  const gate = GATE_NAMES[selectedGate] ? selectedGate : "AND";
  const baseName = title || COMPONENT_NAMES[type] || "Componente";
  const accessibleName = type === "logicGate" ? `${baseName} ${GATE_NAMES[gate]}` : baseName;
  const gateClass = type === "logicGate" ? ` component-symbol--${gate.toLowerCase()}` : "";
  const classes = `component-symbol component-symbol--${type || "unknown"}${gateClass}${className ? ` ${className}` : ""}`;

  return (
    <span className={classes} style={{ "--component-symbol-size": `${size}px` }}>
      <svg
        className="component-symbol__svg"
        viewBox="0 0 100 72"
        role="img"
        aria-label={accessibleName}
        focusable="false"
      >
        <title>{accessibleName}</title>
        <g className="component-symbol__drawing" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <SymbolDrawing type={type} icon={icon} gate={gate} />
        </g>
      </svg>
    </span>
  );
}

export default ComponentSymbol;


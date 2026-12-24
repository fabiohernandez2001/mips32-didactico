# SPECS: Simulador didáctico de ruta de datos MIPS32

## Objetivo

Crear una aplicación web didáctica y funcional que permita editar y simular una ruta de datos MIPS32 monociclo. La aplicación debe abrir mostrando una ruta de datos MIPS32 ya montada y conectada. El usuario puede colocar, mover y conectar componentes desde una barra de herramientas. **La topología y las conexiones editadas son la fuente real del cálculo:** si se cambia o interrumpe un camino, la simulación debe reflejar ese cambio, no ejecutar una implementación MIPS oculta que ignore el diagrama.

La interfaz, las explicaciones y los mensajes visibles deben estar en español. La tecnología web queda a elección de quien implemente el proyecto; no se requiere una cuenta, backend ni servicio externo.

## Decisiones acordadas

- Arquitectura: MIPS32 monociclo.
- Edición: colocar y mover componentes, y conectarlos.
- Semántica: la simulación se evalúa desde los componentes y conexiones presentes en el diagrama.
- Instrucciones iniciales: `add`, `sub`, `and`, `or`, `slt`, `addi`, `lw`, `sw`, `beq`, `j`.
- Entradas editables: programa en ensamblador, PC inicial, registros y memoria de datos.
- Ejecución: avance paso a paso y modo continuo con pausa y reinicio.

## Experiencia y estructura de la interfaz

La vista de trabajo debe organizar con claridad:

1. **Barra de componentes:** permite elegir un componente y colocarlo en el área de diseño.
2. **Área de diseño:** muestra el datapath MIPS32 inicial. Permite mover componentes, crear conexiones entre puertos compatibles y seleccionar componentes o cables.
3. **Panel de información:** explica el componente o cable seleccionado y muestra sus puertos, anchos y valores actuales de entrada y salida.
4. **Formulario de programa y estado inicial:** edita el ensamblador, el PC, el contenido inicial de registros y la memoria de datos.
5. **Controles de simulación:** paso, ejecutar continuamente, pausa y reinicio de la ejecución.
6. **Panel de estado:** muestra el ciclo actual, el PC, la instrucción activa, el resultado de la ejecución y los errores de ensamblado o del circuito.

La distribución debe permitir observar el circuito y su estado durante una ejecución sin que las ventanas de explicación oculten permanentemente la ruta de datos. Las explicaciones deben abrirse de forma contextual al seleccionar un componente o señal.

## Componentes del circuito

El circuito inicial y la barra deben ofrecer los bloques funcionales necesarios para ejecutar el subconjunto acordado. Como mínimo:

- PC y elementos de estado secuencial.
- Memoria de instrucciones.
- Banco de 32 registros, con dos puertos de lectura y uno de escritura.
- Memoria de datos.
- ALU y control de ALU.
- Unidad de control de instrucciones.
- Multiplexores para selección de registro destino, operando de ALU, dato de escritura y siguiente PC.
- Sumadores para `PC + 4` y destino de rama.
- Extensión de signo, desplazamiento a la izquierda y lógica de selección de rama/salto.
- Constantes y bloques lógicos auxiliares necesarios para montar o editar la ruta.

Cada bloque tiene puertos de entrada y salida explícitos. Los puertos indican nombre y ancho de señal. Como regla general, los datos y direcciones son de 32 bits; las señales de control y las condiciones booleanas son de 1 bit. Las señales de instrucción y los campos derivados conservan el ancho que define MIPS32.

El datapath inicial debe incluir conexiones funcionales para las diez instrucciones acordadas. Los cables tienen dirección y ancho. El editor debe impedir conexiones de anchos incompatibles o presentar un error claro antes de simular. Los componentes pueden ser recolocados sin alterar sus conexiones.

La edición debe permitir corregir una topología: seleccionar y retirar un componente o cable, además de conectar componentes. La simulación no debe continuar como si el circuito estuviera completo cuando falte una conexión necesaria, haya más de un controlador para una señal o exista una incompatibilidad. Debe señalar el puerto o bloque que causa el problema.

## Información didáctica

Cada componente disponible debe tener una ventana o panel contextual en español con:

- Nombre y propósito dentro del procesador.
- Explicación sencilla de su funcionamiento.
- Descripción de cada puerto de entrada y salida, con su ancho.
- Instrucciones del subconjunto que pueden usarlo.
- Valor actual de sus señales durante la simulación.

Al seleccionar un cable o puerto, se debe poder consultar el nombre, ancho y valor de la señal en ese punto. La selección de un componente o cable debe mostrar valores tanto de entrada como de salida. La señalización por color debe distinguir los bloques y cables activos durante el ciclo actual; el valor también debe aparecer como texto para que la información no dependa solo del color.

## Ensamblador y estado inicial

El formulario acepta un programa MIPS en texto, con una instrucción por línea, comentarios y etiquetas para ramas y saltos. Debe admitir la sintaxis habitual de las diez instrucciones acordadas:

```asm
add  rd, rs, rt
sub  rd, rs, rt
and  rd, rs, rt
or   rd, rs, rt
slt  rd, rs, rt
addi rt, rs, inmediato
lw   rt, desplazamiento(base)
sw   rt, desplazamiento(base)
beq  rs, rt, etiqueta
j    etiqueta
```

Debe aceptarse la numeración de registros `$0`–`$31` y sus nombres MIPS habituales. Los errores de sintaxis, instrucciones no admitidas, etiquetas sin resolver y operandos fuera de rango deben identificar la línea y explicar el problema en español.

El formulario permite establecer el PC inicial y valores iniciales de registros y direcciones de memoria de datos. Para una carga nueva, usar como valores iniciales el inicio del programa para el PC y cero para registros y memoria que el usuario no haya especificado. El registro `$zero` siempre vale cero y no admite escritura. Los valores se interpretan como palabras de 32 bits; la interfaz debe indicar el formato numérico usado y permitir revisar los valores actuales.

La memoria de datos usa direcciones MIPS de byte; `lw` y `sw` acceden a palabras de 32 bits alineadas a 4 bytes. Una dirección desalineada debe producir un error de ejecución comprensible, no una escritura silenciosa en otra posición.

## Semántica de ejecución

- Cada paso ejecuta una instrucción completa en un ciclo monociclo.
- Durante el ciclo, la unidad de control decodifica la instrucción y el circuito propaga señales por las conexiones activas.
- Al cerrar el ciclo, los elementos secuenciales actualizan su estado: como mínimo PC, banco de registros y memoria de datos cuando corresponda.
- En modo continuo, los ciclos avanzan hasta que el usuario pause, reinicie o el programa termine por quedar el PC fuera del programa cargado. Los errores del circuito o de ejecución pausan el avance y se muestran junto a su ubicación.
- El reinicio de ejecución devuelve el PC, registros y memoria a los valores iniciales actuales del formulario y pone el contador de ciclos a cero; no cambia el ensamblador ni el diseño del circuito.
- El paso y el modo continuo usan exactamente el mismo evaluador del circuito.

Las operaciones deben respetar el ancho de 32 bits. `slt` hace comparación con signo. `addi` extiende con signo su inmediato. `lw` y `sw` calculan la dirección sumando el desplazamiento con signo al registro base. `beq` compara ambos registros y, si son iguales, calcula el destino relativo a `PC + 4` usando el desplazamiento extendido con signo desplazado dos bits. `j` construye el destino usando los 26 bits de dirección de la instrucción y los cuatro bits altos de `PC + 4`, con los dos bits bajos en cero.

## Visualización por ciclo

En cada paso deben actualizarse en sincronía con la ejecución:

- Los bloques y cables que reciben o transportan señales.
- Los valores legibles de entradas y salidas de los componentes seleccionados.
- El PC actual y siguiente, la instrucción activa y el número de ciclo.
- Los registros escritos y las lecturas/escrituras de memoria producidas por ese ciclo.
- La señal de control que toma cada multiplexor y la ruta elegida, cuando corresponda.

La visualización debe corresponder a los valores calculados por la topología actual. Si una conexión editada cambia el resultado, los valores mostrados y el estado arquitectónico posterior deben reflejarlo.

## Criterios de aceptación

1. Al abrir la aplicación aparece un datapath MIPS32 monociclo conectado y listo para simular.
2. Se pueden añadir bloques desde la barra, moverlos, conectarlos y retirar bloques o cables.
3. Una modificación de conexiones afecta al resultado simulado; no se ignora en favor de una ruta interna fija.
4. Una conexión inválida o un circuito incompleto impide la simulación y explica cómo localizar el problema.
5. Cada componente puede consultarse en español y expone explicación, puertos, anchos y valores de señal.
6. Los datos de entrada permiten definir el programa, PC inicial, registros y memoria de datos.
7. Las diez instrucciones listadas se ensamblan y ejecutan de acuerdo con la semántica especificada.
8. El usuario puede avanzar un ciclo, ejecutar continuamente, pausar y reiniciar desde el estado inicial del formulario.
9. La interfaz muestra la ruta activa y los resultados de cada ciclo, incluidos cambios en registros y memoria.
10. El proyecto incluye instrucciones claras en español para instalar o iniciar la aplicación en un entorno de desarrollo local.

## Alcance de la primera versión

Implementar el simulador web monociclo y el subconjunto de instrucciones de este documento. No implementar segmentación, coprocesador, excepciones completas, interrupciones ni instrucciones fuera de la lista acordada.

## Fase 2 aprobada: diseño visual y módulos jerárquicos

Esta fase amplía la primera versión sin cambiar la arquitectura MIPS32 monociclo ni la semántica de las instrucciones. Las decisiones de esta sección se acordaron con el usuario y deben tratarse como requisitos, no como opciones pendientes.

### 1. Representación visual de los componentes

- Actualizar la representación de cada tipo de componente disponible en el datapath para que se reconozca como su símbolo eléctrico o lógico habitual cuando exista una referencia convencional clara.
- Si no existe una representación de referencia adecuada para un componente, conservar para ese componente su representación visual actual. No sustituirla por un símbolo inventado o ambiguo.
- Aplicar la regla a todos los tipos que ya ofrece la paleta: PC, memoria de instrucciones, campos de instrucción, banco de registros, unidad de control, control de ALU, multiplexor 2:1, sumador, extensión de signo, desplazador, ALU, lógica AND de rama, formador de destino de salto, memoria de datos y constante. Las instancias del mismo tipo comparten su representación, adaptada a su configuración cuando proceda.
- La representación nueva conserva nombre, puertos, dirección de conexión, anchos y valores de señal. No cambia el comportamiento del simulador ni la forma en que se evalúan los cables.
- Mantener el diseño responsive e interactivo. Los estados seleccionado, activo, sin señal y error deben seguir siendo distinguibles, y los valores deben continuar disponibles como texto además del color.
- Para los componentes añadidos en la biblioteca lógica, usar símbolos reconocibles de compuertas. No usar ilustraciones decorativas en lugar de símbolos de circuito.

### 2. Pestañas internas y vistas de descomposición

- La aplicación usa páginas internas con pestañas, no ventanas separadas del navegador ni ventanas emergentes. La pestaña del datapath MIPS32 permanece disponible mientras se abren otras vistas.
- Cada instancia de un componente del datapath ofrece la acción **Ver interior**. Esta acción abre su vista interna en una pestaña nueva de la aplicación, identificada con el nombre del componente. Las pestañas se pueden activar y cerrar sin perder el estado de otras vistas.
- La vista interna presenta un esquema jerárquico que explica cómo se forma funcionalmente el componente. Debe mostrar subcomponentes y conexiones, y hacer corresponder sus puertos de frontera con los puertos externos del bloque seleccionado.
- Las vistas de los componentes MIPS32 son de consulta: permiten seleccionar subcomponentes y consultar su explicación, entradas, salidas, anchos y valores actuales cuando la simulación tenga señales disponibles. No permiten alterar accidentalmente la implementación base del simulador.
- La vista conserva una jerarquía útil para enseñar el circuito: los bloques de lógica combinacional se descomponen hasta compuertas; los bloques secuenciales y memorias se presentan mediante celdas o arreglos de almacenamiento con los decodificadores y controles relevantes, sin expandir todas las celdas en miles de compuertas.
- La vista debe ser honesta sobre su nivel de detalle: es un esquema lógico funcional para aprendizaje, no una representación de transistores ni la afirmación de que exista una única implementación física posible.

La descomposición debe cubrir todos los tipos de componente disponibles en la paleta actual: PC, memoria de instrucciones, campos de instrucción, banco de registros, unidad de control, control de ALU, multiplexor 2:1, sumador, extensión de signo, desplazador a la izquierda, ALU, lógica AND de rama, formador de destino de salto, memoria de datos y constante. Si varias instancias comparten tipo, pueden compartir la definición interna, pero abrirán la vista desde la instancia seleccionada y mostrarán su nombre, configuración y señales.

Desglose funcional mínimo que debe aparecer en las vistas internas:

| Componente | Estructura interna que se debe mostrar |
| --- | --- |
| PC | Registro secuencial de 32 bits, con entrada del siguiente PC y salida del valor actual. |
| Memoria de instrucciones | Arreglo de palabras del programa, selección por dirección y salida de la instrucción seleccionada. |
| Campos de instrucción | Conexiones de bits que separan `opcode`, `rs`, `rt`, `rd`, `immediate`, `funct` e `índice de salto`. |
| Banco de registros | Arreglo de 32 registros de 32 bits, dos rutas de lectura, decodificación y habilitación de escritura; `$zero` conectado a cero y protegido contra escritura. |
| Unidad de control | Decodificador de `opcode` y lógica booleana que genera las señales de control visibles en sus puertos. |
| Control de ALU | Lógica de decodificación de `ALUOp` y `funct` que produce la operación de la ALU. |
| Multiplexor 2:1 | Celda de selección de un bit replicada para cada bit del ancho configurado, con la señal `select` común. |
| Sumador | Celdas de suma por bit conectadas por acarreo. La vista muestra entradas, sumas parciales y acarreos como modelo lógico didáctico, sin afirmar que sea la única implementación. |
| Extensión de signo | Conexión directa de los 16 bits de entrada a los bits bajos y réplica del bit de signo en los bits altos. |
| Desplazador a la izquierda | Reordenamiento de cableado: los bits de entrada se desplazan dos posiciones y los dos bits bajos de salida valen cero. |
| ALU | Selección de operación y bloques funcionales para suma, resta, AND, OR y comparación con signo, más la lógica de salida `Zero`. |
| Lógica AND de rama | Una puerta AND entre `Branch` y `Zero`. |
| Formador de destino de salto | Conexión de `PC + 4[31:28]`, el índice de salto de 26 bits y dos bits bajos puestos a cero. |
| Memoria de datos | Arreglo de palabras, selección por dirección y controles de lectura/escritura conectados a los puertos del bloque. |
| Constante | Configuración del valor fijo y representación de sus bits de salida. |

Las conexiones entre subcomponentes deben conservar los anchos que correspondan y llegar a los puertos externos correctos. Los bloques de almacenamiento se muestran como celdas o arreglos; la explicación no necesita dibujar cada bit de memoria como una compuerta independiente.

### 3. Editor de módulos propios

- Desde una nueva pestaña se puede crear y editar un módulo propio mediante un editor gráfico de componentes y cables.
- La biblioteca inicial contiene compuertas AND, OR, NOT (inversor), NAND, NOR, XOR y XNOR. Las puertas operan sobre señales de 1 bit y muestran su símbolo, entradas, salida y explicación didáctica.
- El editor permite colocar, mover, conectar y retirar compuertas, divisores de bus y reunidores de bus. Los divisores separan una señal vectorial en bits identificables; los reunidores forman un vector en el orden de bits indicado en pantalla. El orden común es LSB→MSB: bit 0 en el extremo menos significativo; la interfaz etiqueta cada segmento en ese orden.
- El usuario puede definir puertos externos de entrada y salida para cada módulo, asignando nombre, dirección y ancho configurable de 1 a 32 bits. Las puertas siguen siendo de 1 bit; para conectar buses con puertas, el usuario debe usar divisores y reunidores de bus explícitos.
- Los identificadores técnicos de puertos y segmentos se normalizan a minúsculas ASCII con letras, dígitos, guion o guion bajo. El editor agrega `id_` si un identificador comienza por un dígito o coincide con una clave reservada de JavaScript; las etiquetas visibles conservan texto libre.
- Los módulos de esta fase son combinacionales: la biblioteca no incluye celdas de estado ni memoria para crear módulos secuenciales propios.
- El sistema valida que los cables conecten puertos compatibles, que cada bit o entrada requerida tenga una fuente única y que el módulo tenga una salida válida. Los errores señalan el puerto o conexión afectada y bloquean el uso de un módulo inválido.
- El valor de salida de un módulo se calcula a partir de su esquema interno. El simulador no debe sustituir ni ignorar las compuertas y conexiones dibujadas por una operación oculta predeterminada.
- Los módulos guardados se pueden volver a abrir y editar, y aparecen en la barra de componentes para insertarlos en el datapath MIPS32 y conectarlos como cualquier otro bloque. La compatibilidad de cada cable se valida por ancho.
- Todas las instancias de un módulo guardado comparten su definición. Al guardar una edición, las instancias colocadas usan esa definición actualizada; si el cambio vuelve incompatible algún cable existente, el editor señala la conexión y bloquea la simulación hasta corregirla.
- En coherencia con el alcance existente sin cuenta ni backend, guardar los módulos de forma persistente en el almacenamiento local del navegador. Deben seguir disponibles al recargar la aplicación en el mismo navegador y origen; no se promete sincronización entre dispositivos.

### Criterios de aceptación adicionales

11. Cada tipo de componente existente usa una referencia eléctrica o lógica convencional cuando se identifica una adecuada; en los casos sin referencia clara conserva su aspecto actual.
12. El nuevo diseño mantiene visibles el nombre, puertos, anchos, conexiones, valores de señal y estados activos o de error, y se adapta a pantallas estrechas.
13. El usuario puede abrir una vista interna en una pestaña de la aplicación desde cada instancia del datapath sin cerrar ni reemplazar la pestaña MIPS32.
14. La vista interna cubre los quince tipos de la paleta actual, relaciona los puertos internos con los externos y expone una descomposición jerárquica con señales y explicaciones.
15. Las compuertas AND, OR, NOT, NAND, NOR, XOR y XNOR se pueden colocar y conectar en el editor de módulos; su salida coincide con su tabla de verdad.
16. El usuario puede crear módulos con entradas y salidas configurables de 1 a 32 bits, guardar el diseño y recuperarlo tras recargar la aplicación.
17. Los divisores y reunidores permiten construir señales vectoriales con bits ordenados y conectar esos vectores a módulos reutilizables; las puertas operan únicamente sobre un bit.
18. Un módulo guardado aparece en la barra, puede insertarse y conectarse en el datapath y produce las señales calculadas por su esquema interno.
19. Una conexión incompatible, una entrada requerida sin fuente o una salida no definida se informa claramente y no permite ejecutar el circuito como si el módulo fuera válido.
20. Abrir, consultar o cerrar pestañas de módulos y componentes no altera el estado de ejecución del datapath MIPS32.
21. Al guardar una edición de un módulo, todas sus instancias usan la definición actualizada; cualquier cable que quede incompatible se marca y bloquea la simulación hasta corregirlo.

### Fuera de alcance de esta fase

- Ventanas independientes del navegador, backend, cuentas y sincronización de módulos entre dispositivos.
- Edición de las vistas internas de los componentes MIPS32 ya definidos; estas vistas son de consulta. Los módulos propios sí se pueden editar.
- Descomposición de memorias o registros en transistores o en una lista exhaustiva de compuertas por cada bit almacenado.
- Ampliar el conjunto de instrucciones MIPS32 o cambiar la semántica ya acordada.


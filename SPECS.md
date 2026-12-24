# SPECS: Simulador didÃ¡ctico de ruta de datos MIPS32

## Objetivo

Crear una aplicaciÃ³n web didÃ¡ctica y funcional que permita editar y simular una ruta de datos MIPS32 monociclo. La aplicaciÃ³n debe abrir mostrando una ruta de datos MIPS32 ya montada y conectada. El usuario puede colocar, mover y conectar componentes desde una barra de herramientas. **La topologÃ­a y las conexiones editadas son la fuente real del cÃ¡lculo:** si se cambia o interrumpe un camino, la simulaciÃ³n debe reflejar ese cambio, no ejecutar una implementaciÃ³n MIPS oculta que ignore el diagrama.

La interfaz, las explicaciones y los mensajes visibles deben estar en espaÃ±ol. La tecnologÃ­a web queda a elecciÃ³n de quien implemente el proyecto; no se requiere una cuenta, backend ni servicio externo.

## Decisiones acordadas

- Arquitectura: MIPS32 monociclo.
- EdiciÃ³n: colocar y mover componentes, y conectarlos.
- SemÃ¡ntica: la simulaciÃ³n se evalÃºa desde los componentes y conexiones presentes en el diagrama.
- Instrucciones iniciales: `add`, `sub`, `and`, `or`, `slt`, `addi`, `lw`, `sw`, `beq`, `j`.
- Entradas editables: programa en ensamblador, PC inicial, registros y memoria de datos.
- EjecuciÃ³n: avance paso a paso y modo continuo con pausa y reinicio.

## Experiencia y estructura de la interfaz

La vista de trabajo debe organizar con claridad:

1. **Barra de componentes:** permite elegir un componente y colocarlo en el Ã¡rea de diseÃ±o.
2. **Ãrea de diseÃ±o:** muestra el datapath MIPS32 inicial. Permite mover componentes, crear conexiones entre puertos compatibles y seleccionar componentes o cables.
3. **Panel de informaciÃ³n:** explica el componente o cable seleccionado y muestra sus puertos, anchos y valores actuales de entrada y salida.
4. **Formulario de programa y estado inicial:** edita el ensamblador, el PC, el contenido inicial de registros y la memoria de datos.
5. **Controles de simulaciÃ³n:** paso, ejecutar continuamente, pausa y reinicio de la ejecuciÃ³n.
6. **Panel de estado:** muestra el ciclo actual, el PC, la instrucciÃ³n activa, el resultado de la ejecuciÃ³n y los errores de ensamblado o del circuito.

La distribuciÃ³n debe permitir observar el circuito y su estado durante una ejecuciÃ³n sin que las ventanas de explicaciÃ³n oculten permanentemente la ruta de datos. Las explicaciones deben abrirse de forma contextual al seleccionar un componente o seÃ±al.

## Componentes del circuito

El circuito inicial y la barra deben ofrecer los bloques funcionales necesarios para ejecutar el subconjunto acordado. Como mÃ­nimo:

- PC y elementos de estado secuencial.
- Memoria de instrucciones.
- Banco de 32 registros, con dos puertos de lectura y uno de escritura.
- Memoria de datos.
- ALU y control de ALU.
- Unidad de control de instrucciones.
- Multiplexores para selecciÃ³n de registro destino, operando de ALU, dato de escritura y siguiente PC.
- Sumadores para `PC + 4` y destino de rama.
- ExtensiÃ³n de signo, desplazamiento a la izquierda y lÃ³gica de selecciÃ³n de rama/salto.
- Constantes y bloques lÃ³gicos auxiliares necesarios para montar o editar la ruta.

Cada bloque tiene puertos de entrada y salida explÃ­citos. Los puertos indican nombre y ancho de seÃ±al. Como regla general, los datos y direcciones son de 32 bits; las seÃ±ales de control y las condiciones booleanas son de 1 bit. Las seÃ±ales de instrucciÃ³n y los campos derivados conservan el ancho que define MIPS32.

El datapath inicial debe incluir conexiones funcionales para las diez instrucciones acordadas. Los cables tienen direcciÃ³n y ancho. El editor debe impedir conexiones de anchos incompatibles o presentar un error claro antes de simular. Los componentes pueden ser recolocados sin alterar sus conexiones.

La ediciÃ³n debe permitir corregir una topologÃ­a: seleccionar y retirar un componente o cable, ademÃ¡s de conectar componentes. La simulaciÃ³n no debe continuar como si el circuito estuviera completo cuando falte una conexiÃ³n necesaria, haya mÃ¡s de un controlador para una seÃ±al o exista una incompatibilidad. Debe seÃ±alar el puerto o bloque que causa el problema.

## InformaciÃ³n didÃ¡ctica

Cada componente disponible debe tener una ventana o panel contextual en espaÃ±ol con:

- Nombre y propÃ³sito dentro del procesador.
- ExplicaciÃ³n sencilla de su funcionamiento.
- DescripciÃ³n de cada puerto de entrada y salida, con su ancho.
- Instrucciones del subconjunto que pueden usarlo.
- Valor actual de sus seÃ±ales durante la simulaciÃ³n.

Al seleccionar un cable o puerto, se debe poder consultar el nombre, ancho y valor de la seÃ±al en ese punto. La selecciÃ³n de un componente o cable debe mostrar valores tanto de entrada como de salida. La seÃ±alizaciÃ³n por color debe distinguir los bloques y cables activos durante el ciclo actual; el valor tambiÃ©n debe aparecer como texto para que la informaciÃ³n no dependa solo del color.

## Ensamblador y estado inicial

El formulario acepta un programa MIPS en texto, con una instrucciÃ³n por lÃ­nea, comentarios y etiquetas para ramas y saltos. Debe admitir la sintaxis habitual de las diez instrucciones acordadas:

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

Debe aceptarse la numeraciÃ³n de registros `$0`â€“`$31` y sus nombres MIPS habituales. Los errores de sintaxis, instrucciones no admitidas, etiquetas sin resolver y operandos fuera de rango deben identificar la lÃ­nea y explicar el problema en espaÃ±ol.

El formulario permite establecer el PC inicial y valores iniciales de registros y direcciones de memoria de datos. Para una carga nueva, usar como valores iniciales el inicio del programa para el PC y cero para registros y memoria que el usuario no haya especificado. El registro `$zero` siempre vale cero y no admite escritura. Los valores se interpretan como palabras de 32 bits; la interfaz debe indicar el formato numÃ©rico usado y permitir revisar los valores actuales.

La memoria de datos usa direcciones MIPS de byte; `lw` y `sw` acceden a palabras de 32 bits alineadas a 4 bytes. Una direcciÃ³n desalineada debe producir un error de ejecuciÃ³n comprensible, no una escritura silenciosa en otra posiciÃ³n.

## SemÃ¡ntica de ejecuciÃ³n

- Cada paso ejecuta una instrucciÃ³n completa en un ciclo monociclo.
- Durante el ciclo, la unidad de control decodifica la instrucciÃ³n y el circuito propaga seÃ±ales por las conexiones activas.
- Al cerrar el ciclo, los elementos secuenciales actualizan su estado: como mÃ­nimo PC, banco de registros y memoria de datos cuando corresponda.
- En modo continuo, los ciclos avanzan hasta que el usuario pause, reinicie o el programa termine por quedar el PC fuera del programa cargado. Los errores del circuito o de ejecuciÃ³n pausan el avance y se muestran junto a su ubicaciÃ³n.
- El reinicio de ejecuciÃ³n devuelve el PC, registros y memoria a los valores iniciales actuales del formulario y pone el contador de ciclos a cero; no cambia el ensamblador ni el diseÃ±o del circuito.
- El paso y el modo continuo usan exactamente el mismo evaluador del circuito.

Las operaciones deben respetar el ancho de 32 bits. `slt` hace comparaciÃ³n con signo. `addi` extiende con signo su inmediato. `lw` y `sw` calculan la direcciÃ³n sumando el desplazamiento con signo al registro base. `beq` compara ambos registros y, si son iguales, calcula el destino relativo a `PC + 4` usando el desplazamiento extendido con signo desplazado dos bits. `j` construye el destino usando los 26 bits de direcciÃ³n de la instrucciÃ³n y los cuatro bits altos de `PC + 4`, con los dos bits bajos en cero.

## VisualizaciÃ³n por ciclo

En cada paso deben actualizarse en sincronÃ­a con la ejecuciÃ³n:

- Los bloques y cables que reciben o transportan seÃ±ales.
- Los valores legibles de entradas y salidas de los componentes seleccionados.
- El PC actual y siguiente, la instrucciÃ³n activa y el nÃºmero de ciclo.
- Los registros escritos y las lecturas/escrituras de memoria producidas por ese ciclo.
- La seÃ±al de control que toma cada multiplexor y la ruta elegida, cuando corresponda.

La visualizaciÃ³n debe corresponder a los valores calculados por la topologÃ­a actual. Si una conexiÃ³n editada cambia el resultado, los valores mostrados y el estado arquitectÃ³nico posterior deben reflejarlo.

## Criterios de aceptaciÃ³n

1. Al abrir la aplicaciÃ³n aparece un datapath MIPS32 monociclo conectado y listo para simular.
2. Se pueden aÃ±adir bloques desde la barra, moverlos, conectarlos y retirar bloques o cables.
3. Una modificaciÃ³n de conexiones afecta al resultado simulado; no se ignora en favor de una ruta interna fija.
4. Una conexiÃ³n invÃ¡lida o un circuito incompleto impide la simulaciÃ³n y explica cÃ³mo localizar el problema.
5. Cada componente puede consultarse en espaÃ±ol y expone explicaciÃ³n, puertos, anchos y valores de seÃ±al.
6. Los datos de entrada permiten definir el programa, PC inicial, registros y memoria de datos.
7. Las diez instrucciones listadas se ensamblan y ejecutan de acuerdo con la semÃ¡ntica especificada.
8. El usuario puede avanzar un ciclo, ejecutar continuamente, pausar y reiniciar desde el estado inicial del formulario.
9. La interfaz muestra la ruta activa y los resultados de cada ciclo, incluidos cambios en registros y memoria.
10. El proyecto incluye instrucciones claras en espaÃ±ol para instalar o iniciar la aplicaciÃ³n en un entorno de desarrollo local.

## Alcance de la primera versiÃ³n

Implementar el simulador web monociclo y el subconjunto de instrucciones de este documento. No implementar segmentaciÃ³n, coprocesador, excepciones completas, interrupciones ni instrucciones fuera de la lista acordada.

## Fase 2 aprobada: diseÃ±o visual y mÃ³dulos jerÃ¡rquicos

Esta fase amplÃ­a la primera versiÃ³n sin cambiar la arquitectura MIPS32 monociclo ni la semÃ¡ntica de las instrucciones. Las decisiones de esta secciÃ³n se acordaron con el usuario y deben tratarse como requisitos, no como opciones pendientes.

### 1. RepresentaciÃ³n visual de los componentes

- Actualizar la representaciÃ³n de cada tipo de componente disponible en el datapath para que se reconozca como su sÃ­mbolo elÃ©ctrico o lÃ³gico habitual cuando exista una referencia convencional clara.
- Si no existe una representaciÃ³n de referencia adecuada para un componente, conservar para ese componente su representaciÃ³n visual actual. No sustituirla por un sÃ­mbolo inventado o ambiguo.
- Aplicar la regla a todos los tipos que ya ofrece la paleta: PC, memoria de instrucciones, campos de instrucciÃ³n, banco de registros, unidad de control, control de ALU, multiplexor 2:1, sumador, extensiÃ³n de signo, desplazador, ALU, lÃ³gica AND de rama, formador de destino de salto, memoria de datos y constante. Las instancias del mismo tipo comparten su representaciÃ³n, adaptada a su configuraciÃ³n cuando proceda.
- La representaciÃ³n nueva conserva nombre, puertos, direcciÃ³n de conexiÃ³n, anchos y valores de seÃ±al. No cambia el comportamiento del simulador ni la forma en que se evalÃºan los cables.
- Mantener el diseÃ±o responsive e interactivo. Los estados seleccionado, activo, sin seÃ±al y error deben seguir siendo distinguibles, y los valores deben continuar disponibles como texto ademÃ¡s del color.
- Para los componentes aÃ±adidos en la biblioteca lÃ³gica, usar sÃ­mbolos reconocibles de compuertas. No usar ilustraciones decorativas en lugar de sÃ­mbolos de circuito.

### 2. PestaÃ±as internas y vistas de descomposiciÃ³n

- La aplicaciÃ³n usa pÃ¡ginas internas con pestaÃ±as, no ventanas separadas del navegador ni ventanas emergentes. La pestaÃ±a del datapath MIPS32 permanece disponible mientras se abren otras vistas.
- Cada instancia de un componente del datapath ofrece la acciÃ³n **Ver interior**. Esta acciÃ³n abre su vista interna en una pestaÃ±a nueva de la aplicaciÃ³n, identificada con el nombre del componente. Las pestaÃ±as se pueden activar y cerrar sin perder el estado de otras vistas.
- La vista interna presenta un esquema jerÃ¡rquico que explica cÃ³mo se forma funcionalmente el componente. Debe mostrar subcomponentes y conexiones, y hacer corresponder sus puertos de frontera con los puertos externos del bloque seleccionado.
- Las vistas de los componentes MIPS32 son de consulta: permiten seleccionar subcomponentes y consultar su explicaciÃ³n, entradas, salidas, anchos y valores actuales cuando la simulaciÃ³n tenga seÃ±ales disponibles. No permiten alterar accidentalmente la implementaciÃ³n base del simulador.
- La vista conserva una jerarquÃ­a Ãºtil para enseÃ±ar el circuito: los bloques de lÃ³gica combinacional se descomponen hasta compuertas; los bloques secuenciales y memorias se presentan mediante celdas o arreglos de almacenamiento con los decodificadores y controles relevantes, sin expandir todas las celdas en miles de compuertas.
- La vista debe ser honesta sobre su nivel de detalle: es un esquema lÃ³gico funcional para aprendizaje, no una representaciÃ³n de transistores ni la afirmaciÃ³n de que exista una Ãºnica implementaciÃ³n fÃ­sica posible.

La descomposiciÃ³n debe cubrir todos los tipos de componente disponibles en la paleta actual: PC, memoria de instrucciones, campos de instrucciÃ³n, banco de registros, unidad de control, control de ALU, multiplexor 2:1, sumador, extensiÃ³n de signo, desplazador a la izquierda, ALU, lÃ³gica AND de rama, formador de destino de salto, memoria de datos y constante. Si varias instancias comparten tipo, pueden compartir la definiciÃ³n interna, pero abrirÃ¡n la vista desde la instancia seleccionada y mostrarÃ¡n su nombre, configuraciÃ³n y seÃ±ales.

Desglose funcional mÃ­nimo que debe aparecer en las vistas internas:

| Componente | Estructura interna que se debe mostrar |
| --- | --- |
| PC | Registro secuencial de 32 bits, con entrada del siguiente PC y salida del valor actual. |
| Memoria de instrucciones | Arreglo de palabras del programa, selecciÃ³n por direcciÃ³n y salida de la instrucciÃ³n seleccionada. |
| Campos de instrucciÃ³n | Conexiones de bits que separan `opcode`, `rs`, `rt`, `rd`, `immediate`, `funct` e `Ã­ndice de salto`. |
| Banco de registros | Arreglo de 32 registros de 32 bits, dos rutas de lectura, decodificaciÃ³n y habilitaciÃ³n de escritura; `$zero` conectado a cero y protegido contra escritura. |
| Unidad de control | Decodificador de `opcode` y lÃ³gica booleana que genera las seÃ±ales de control visibles en sus puertos. |
| Control de ALU | LÃ³gica de decodificaciÃ³n de `ALUOp` y `funct` que produce la operaciÃ³n de la ALU. |
| Multiplexor 2:1 | Celda de selecciÃ³n de un bit replicada para cada bit del ancho configurado, con la seÃ±al `select` comÃºn. |
| Sumador | Celdas de suma por bit conectadas por acarreo. La vista muestra entradas, sumas parciales y acarreos como modelo lÃ³gico didÃ¡ctico, sin afirmar que sea la Ãºnica implementaciÃ³n. |
| ExtensiÃ³n de signo | ConexiÃ³n directa de los 16 bits de entrada a los bits bajos y rÃ©plica del bit de signo en los bits altos. |
| Desplazador a la izquierda | Reordenamiento de cableado: los bits de entrada se desplazan dos posiciones y los dos bits bajos de salida valen cero. |
| ALU | SelecciÃ³n de operaciÃ³n y bloques funcionales para suma, resta, AND, OR y comparaciÃ³n con signo, mÃ¡s la lÃ³gica de salida `Zero`. |
| LÃ³gica AND de rama | Una puerta AND entre `Branch` y `Zero`. |
| Formador de destino de salto | ConexiÃ³n de `PC + 4[31:28]`, el Ã­ndice de salto de 26 bits y dos bits bajos puestos a cero. |
| Memoria de datos | Arreglo de palabras, selecciÃ³n por direcciÃ³n y controles de lectura/escritura conectados a los puertos del bloque. |
| Constante | ConfiguraciÃ³n del valor fijo y representaciÃ³n de sus bits de salida. |

Las conexiones entre subcomponentes deben conservar los anchos que correspondan y llegar a los puertos externos correctos. Los bloques de almacenamiento se muestran como celdas o arreglos; la explicaciÃ³n no necesita dibujar cada bit de memoria como una compuerta independiente.

### 3. Editor de mÃ³dulos propios

- Desde una nueva pestaÃ±a se puede crear y editar un mÃ³dulo propio mediante un editor grÃ¡fico de componentes y cables.
- La biblioteca inicial contiene compuertas AND, OR, NOT (inversor), NAND, NOR, XOR y XNOR. Las puertas operan sobre seÃ±ales de 1 bit y muestran su sÃ­mbolo, entradas, salida y explicaciÃ³n didÃ¡ctica.
- El editor permite colocar, mover, conectar y retirar compuertas, divisores de bus y reunidores de bus. Los divisores separan una seÃ±al vectorial en bits identificables; los reunidores forman un vector en el orden de bits indicado en pantalla. El orden comÃºn es LSBâ†’MSB: bit 0 en el extremo menos significativo; la interfaz etiqueta cada segmento en ese orden.
- El usuario puede definir puertos externos de entrada y salida para cada mÃ³dulo, asignando nombre, direcciÃ³n y ancho configurable de 1 a 32 bits. Las puertas siguen siendo de 1 bit; para conectar buses con puertas, el usuario debe usar divisores y reunidores de bus explÃ­citos.
- Los identificadores tÃ©cnicos de puertos y segmentos se normalizan a minÃºsculas ASCII con letras, dÃ­gitos, guion o guion bajo. El editor agrega `id_` si un identificador comienza por un dÃ­gito o coincide con una clave reservada de JavaScript; las etiquetas visibles conservan texto libre.
- Los mÃ³dulos de esta fase son combinacionales: la biblioteca no incluye celdas de estado ni memoria para crear mÃ³dulos secuenciales propios.
- El sistema valida que los cables conecten puertos compatibles, que cada bit o entrada requerida tenga una fuente Ãºnica y que el mÃ³dulo tenga una salida vÃ¡lida. Los errores seÃ±alan el puerto o conexiÃ³n afectada y bloquean el uso de un mÃ³dulo invÃ¡lido.
- El valor de salida de un mÃ³dulo se calcula a partir de su esquema interno. El simulador no debe sustituir ni ignorar las compuertas y conexiones dibujadas por una operaciÃ³n oculta predeterminada.
- Los mÃ³dulos guardados se pueden volver a abrir y editar, y aparecen en la barra de componentes para insertarlos en el datapath MIPS32 y conectarlos como cualquier otro bloque. La compatibilidad de cada cable se valida por ancho.
- Todas las instancias de un mÃ³dulo guardado comparten su definiciÃ³n. Al guardar una ediciÃ³n, las instancias colocadas usan esa definiciÃ³n actualizada; si el cambio vuelve incompatible algÃºn cable existente, el editor seÃ±ala la conexiÃ³n y bloquea la simulaciÃ³n hasta corregirla.
- En coherencia con el alcance existente sin cuenta ni backend, guardar los mÃ³dulos de forma persistente en el almacenamiento local del navegador. Deben seguir disponibles al recargar la aplicaciÃ³n en el mismo navegador y origen; no se promete sincronizaciÃ³n entre dispositivos.

### Criterios de aceptaciÃ³n adicionales

11. Cada tipo de componente existente usa una referencia elÃ©ctrica o lÃ³gica convencional cuando se identifica una adecuada; en los casos sin referencia clara conserva su aspecto actual.
12. El nuevo diseÃ±o mantiene visibles el nombre, puertos, anchos, conexiones, valores de seÃ±al y estados activos o de error, y se adapta a pantallas estrechas.
13. El usuario puede abrir una vista interna en una pestaÃ±a de la aplicaciÃ³n desde cada instancia del datapath sin cerrar ni reemplazar la pestaÃ±a MIPS32.
14. La vista interna cubre los quince tipos de la paleta actual, relaciona los puertos internos con los externos y expone una descomposiciÃ³n jerÃ¡rquica con seÃ±ales y explicaciones.
15. Las compuertas AND, OR, NOT, NAND, NOR, XOR y XNOR se pueden colocar y conectar en el editor de mÃ³dulos; su salida coincide con su tabla de verdad.
16. El usuario puede crear mÃ³dulos con entradas y salidas configurables de 1 a 32 bits, guardar el diseÃ±o y recuperarlo tras recargar la aplicaciÃ³n.
17. Los divisores y reunidores permiten construir seÃ±ales vectoriales con bits ordenados y conectar esos vectores a mÃ³dulos reutilizables; las puertas operan Ãºnicamente sobre un bit.
18. Un mÃ³dulo guardado aparece en la barra, puede insertarse y conectarse en el datapath y produce las seÃ±ales calculadas por su esquema interno.
19. Una conexiÃ³n incompatible, una entrada requerida sin fuente o una salida no definida se informa claramente y no permite ejecutar el circuito como si el mÃ³dulo fuera vÃ¡lido.
20. Abrir, consultar o cerrar pestaÃ±as de mÃ³dulos y componentes no altera el estado de ejecuciÃ³n del datapath MIPS32.
21. Al guardar una ediciÃ³n de un mÃ³dulo, todas sus instancias usan la definiciÃ³n actualizada; cualquier cable que quede incompatible se marca y bloquea la simulaciÃ³n hasta corregirlo.

### Fuera de alcance de esta fase

- Ventanas independientes del navegador, backend, cuentas y sincronizaciÃ³n de mÃ³dulos entre dispositivos.
- EdiciÃ³n de las vistas internas de los componentes MIPS32 ya definidos; estas vistas son de consulta. Los mÃ³dulos propios sÃ­ se pueden editar.
- DescomposiciÃ³n de memorias o registros en transistores o en una lista exhaustiva de compuertas por cada bit almacenado.
- Ampliar el conjunto de instrucciones MIPS32 o cambiar la semÃ¡ntica ya acordada.


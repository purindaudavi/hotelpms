// Brand art for the sign-in pages (design "A · Skyline"): towers of hotel floors built from the
// logo's room blocks, standing on two rows of the brand band. All colours come from the
// --sk-* variables in globals.css, so the same SVG switches with the light / dark theme.

type TileKind = "a" | "b" | "c" | "d" | "e" | "f";

const MODULE = 80;
const BAND_TOP = 740;
const HEIGHTS = [1, 3, 2, 5, 3, 1, 4, 2, 6];
const ROOFS = "fecaefcfa";
const BAND_ROW_1 = "abcdefbae";
const BAND_ROW_2 = "cfdacbdfe";
const ROOM_PATTERN = "111110100";
// Lit rooms per floor, bottom floor first (1 = lit). Matches the Figma frame.
const LIT_FLOORS = [
  [],
  ["110011111", "011011111"],
  ["101011111"],
  ["010100000", "011111101", "110001111", "011011001"],
  ["000110000", "100101110"],
  [],
  ["100101001", "111100011", "100100000"],
  ["101111100"],
  ["000100111", "001111111", "111111001", "111011000", "101111011"]
];

function Rooms({ pattern, on, off }: { pattern: string; on: string; off: string }) {
  return (
    <>
      {Array.from(pattern).map((lit, index) => (
        <rect
          fill={lit === "1" ? on : off}
          height={12}
          key={index}
          rx={2}
          width={12}
          x={16 + (index % 3) * 18}
          y={16 + Math.floor(index / 3) * 18}
        />
      ))}
    </>
  );
}

function Tile({ kind, x, y }: { kind: TileKind; x: number; y: number }) {
  const bg = `var(--sk-${kind}-bg)`;
  const fg = `var(--sk-${kind}-fg)`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill={bg} height={MODULE} width={MODULE} />
      {kind === "a" && <path d="M23 16H33A24 24 0 0 1 33 64H23Z" fill={fg} />}
      {kind === "b" && (
        <>
          <rect fill={fg} height={10} rx={3} width={12} x={18} y={28} />
          <path d="M18 42H57A5 5 0 0 1 57 52H18Z" fill={fg} />
        </>
      )}
      {kind === "c" && <path d="M0 16A64 64 0 0 1 64 80H0Z" fill={fg} />}
      {kind === "d" && <Rooms off="var(--sk-d-off)" on={fg} pattern={ROOM_PATTERN} />}
      {kind === "e" && <circle cx={40} cy={40} fill={fg} r={18} />}
      {kind === "f" && <path d="M16 80V64A24 24 0 0 1 64 64V80Z" fill={fg} />}
    </g>
  );
}

function Floor({ tower, lit, x, y }: { tower: 0 | 1; lit: string; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill={`var(--sk-t${tower}-bg)`} height={MODULE} width={MODULE} />
      <Rooms off={`var(--sk-t${tower}-off)`} on={`var(--sk-t${tower}-on)`} pattern={lit} />
    </g>
  );
}

function BandRows() {
  return (
    <>
      {Array.from(BAND_ROW_1).map((kind, index) => (
        <Tile key={`r1-${index}`} kind={kind as TileKind} x={index * MODULE} y={BAND_TOP} />
      ))}
      {Array.from(BAND_ROW_2).map((kind, index) => (
        <Tile key={`r2-${index}`} kind={kind as TileKind} x={index * MODULE} y={BAND_TOP + MODULE} />
      ))}
    </>
  );
}

/** The skyline and band, 9 modules wide. Anchored to the bottom of its panel. */
export function SkylineArt({ className = "" }: { className?: string }) {
  const top = BAND_TOP - Math.max(...HEIGHTS) * MODULE;
  return (
    <svg
      aria-hidden="true"
      className={className}
      focusable="false"
      preserveAspectRatio="xMidYMax meet"
      viewBox={`0 ${top} ${9 * MODULE} ${900 - top}`}
    >
      {HEIGHTS.map((height, column) => (
        <g key={column}>
          {LIT_FLOORS[column].map((lit, floor) => (
            <Floor
              key={floor}
              lit={lit}
              tower={column % 2 === 0 ? 0 : 1}
              x={column * MODULE}
              y={BAND_TOP - (floor + 1) * MODULE}
            />
          ))}
          <Tile kind={ROOFS[column] as TileKind} x={column * MODULE} y={BAND_TOP - height * MODULE} />
        </g>
      ))}
      <BandRows />
    </svg>
  );
}

/** Just the two band rows, for narrow screens where the skyline panel is hidden. */
export function BandStrip({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      focusable="false"
      preserveAspectRatio="xMidYMax meet"
      viewBox={`0 ${BAND_TOP} ${9 * MODULE} ${2 * MODULE}`}
    >
      <BandRows />
    </svg>
  );
}

/** The DMS letters from the logo, drawn as one path so they stay sharp and follow the text colour. */
export function DmsWordmark({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-label="Destination Management System"
      className={className}
      role="img"
      viewBox="0 0 1366 351"
    >
      <path d="M93.5,237.3 L93.5,274.0 L93.8,275.3 L94.3,275.8 L95.6,276.2 L288.6,276.2 L291.6,275.8 L295.7,274.8 L301.6,272.1 L304.3,270.1 L307.1,267.3 L308.3,265.7 L309.1,263.7 L309.1,251.6 L308.0,247.3 L306.8,245.1 L304.8,242.3 L300.7,238.8 L295.6,236.5 L291.5,235.6 L95.1,235.6 L93.7,236.5 Z M101.8,192.8 L100.8,194.3 L99.8,196.8 L99.3,200.7 L99.3,223.8 L100.1,225.3 L102.0,225.8 L143.2,225.8 L144.7,225.1 L145.1,224.3 L145.2,207.1 L145.0,198.8 L144.2,196.1 L143.1,193.8 L140.3,190.8 L136.5,188.7 L133.1,188.0 L110.6,188.0 L108.2,188.5 L105.8,189.5 L103.6,191.0 Z M449.1,9.5 L448.6,10.7 L448.5,343.2 L448.7,344.6 L449.2,345.3 L450.6,345.8 L520.3,345.8 L521.6,345.5 L522.3,344.5 L522.2,106.0 L522.3,104.3 L523.1,103.3 L523.8,103.5 L524.8,104.5 L548.6,137.0 L622.0,235.6 L657.5,284.1 L663.5,291.8 L668.7,299.3 L673.1,305.1 L674.6,306.3 L676.2,305.8 L701.0,279.3 L750.0,224.3 L794.3,173.0 L813.8,149.5 L842.6,113.6 L843.8,113.1 L844.6,114.3 L844.7,344.6 L845.2,345.3 L846.6,345.8 L931.5,345.8 L933.3,345.2 L933.8,344.1 L933.8,12.2 L933.6,10.3 L932.7,9.2 L930.2,8.7 L925.6,8.6 L844.1,8.7 L842.0,9.0 L840.3,9.8 L800.7,59.2 L706.3,174.6 L690.0,194.0 L689.1,194.3 L688.3,194.1 L687.3,193.1 L622.2,104.8 L563.5,26.7 L553.0,13.1 L549.7,9.3 L547.0,8.7 L454.1,8.6 L450.8,8.7 Z M0.0,10.5 L0.0,51.3 L0.3,52.7 L0.6,87.3 L0.2,208.6 L0.5,222.8 L0.2,228.3 L0.3,268.0 L0.0,272.1 L0.0,343.6 L1.6,345.5 L2.3,345.7 L7.6,345.8 L249.3,345.7 L268.3,344.7 L279.0,343.6 L292.1,341.7 L310.5,337.8 L324.1,333.8 L333.0,330.6 L339.7,327.7 L348.0,323.8 L357.6,318.6 L369.3,311.1 L377.0,305.2 L381.8,301.0 L390.1,292.8 L394.2,288.2 L402.6,277.1 L409.1,266.2 L413.1,258.0 L415.8,251.2 L419.7,239.3 L421.3,233.2 L423.8,220.2 L425.0,210.0 L425.6,198.2 L425.3,178.5 L423.8,159.5 L421.0,141.7 L419.5,135.1 L416.0,122.5 L410.8,108.2 L407.2,99.7 L403.1,91.6 L396.3,80.2 L391.1,72.7 L385.8,66.1 L381.1,60.8 L373.6,53.3 L364.5,45.7 L353.5,38.0 L346.8,34.0 L335.0,27.8 L321.7,22.3 L312.0,19.1 L301.0,16.1 L291.6,14.0 L280.7,12.1 L263.2,9.8 L250.3,9.0 L240.2,8.7 L3.6,8.6 L1.3,9.1 Z M81.2,68.2 L82.5,67.3 L198.7,67.2 L222.7,67.3 L236.0,68.3 L248.0,70.0 L255.0,71.5 L261.3,73.2 L272.8,77.3 L278.5,80.0 L286.7,84.6 L291.7,88.0 L298.8,93.6 L306.6,101.6 L313.2,110.2 L317.2,116.7 L323.6,129.5 L329.0,144.5 L331.8,155.0 L333.7,164.1 L336.0,180.7 L336.6,190.1 L336.6,204.0 L335.8,214.3 L333.5,229.6 L330.8,240.1 L326.7,252.0 L323.7,258.2 L320.7,263.6 L318.0,268.0 L315.2,271.3 L309.2,277.3 L302.6,282.0 L298.3,284.0 L294.5,285.3 L290.5,286.3 L286.8,286.8 L264.6,287.2 L83.8,287.2 L81.7,286.7 L81.1,286.0 L80.8,284.8 L80.7,100.8 L80.8,69.6 Z M972.1,56.1 L969.0,60.5 L965.3,66.6 L961.5,75.2 L960.0,80.1 L958.1,90.6 L957.7,98.7 L958.0,105.3 L959.1,112.8 L960.1,117.1 L963.1,125.3 L967.1,133.0 L970.3,137.8 L973.7,142.2 L980.6,149.3 L986.1,154.1 L992.7,159.1 L1006.0,167.1 L1021.8,174.7 L1036.7,180.5 L1053.8,186.1 L1078.5,193.0 L1094.2,196.8 L1142.2,207.8 L1153.0,210.0 L1185.1,217.2 L1205.0,222.3 L1224.1,228.3 L1232.0,231.6 L1237.2,234.2 L1241.6,236.8 L1246.5,240.3 L1250.3,244.3 L1252.6,247.7 L1254.3,251.7 L1255.3,257.3 L1255.3,261.6 L1254.3,267.1 L1252.8,270.7 L1251.0,274.1 L1247.6,278.3 L1243.6,282.1 L1238.0,286.0 L1231.5,289.3 L1222.1,293.0 L1215.5,295.0 L1207.8,296.8 L1197.0,298.7 L1184.1,300.2 L1170.8,301.3 L1152.2,302.1 L1137.1,302.1 L1120.2,301.5 L1099.3,299.6 L1080.2,296.7 L1070.6,294.8 L1054.7,291.1 L1043.5,288.0 L1029.7,283.6 L1011.2,276.3 L994.7,268.5 L975.5,257.3 L974.7,257.3 L974.1,257.8 L973.8,258.6 L973.8,312.6 L974.3,313.7 L975.2,314.5 L996.1,324.1 L1006.1,328.0 L1017.3,331.8 L1027.2,334.8 L1041.1,338.5 L1055.0,341.6 L1071.6,344.6 L1094.2,347.6 L1117.0,349.6 L1126.5,350.1 L1129.6,350.8 L1174.0,350.8 L1174.8,350.5 L1177.8,350.1 L1201.1,348.7 L1211.3,347.8 L1227.7,345.8 L1247.2,342.7 L1256.5,340.8 L1278.6,335.3 L1290.3,331.5 L1297.0,328.8 L1307.0,324.5 L1315.3,320.2 L1323.3,315.5 L1331.3,309.8 L1338.0,304.3 L1344.5,297.8 L1350.2,290.8 L1355.5,282.8 L1359.5,274.7 L1361.8,268.5 L1363.7,261.5 L1365.1,253.1 L1365.8,251.5 L1365.8,237.7 L1365.2,236.6 L1364.7,232.8 L1362.8,224.1 L1360.7,218.1 L1358.1,212.6 L1353.8,205.7 L1349.2,200.1 L1341.6,192.8 L1330.7,185.2 L1323.8,181.3 L1311.7,175.6 L1297.6,170.2 L1277.6,164.0 L1252.8,157.6 L1219.1,150.0 L1123.1,129.7 L1107.0,125.8 L1094.0,122.0 L1083.8,118.3 L1077.6,115.6 L1072.1,112.7 L1066.3,108.8 L1061.2,104.1 L1057.8,99.6 L1056.1,95.6 L1055.0,89.7 L1055.1,86.5 L1056.3,80.8 L1058.1,77.1 L1060.6,73.7 L1064.3,70.0 L1069.8,65.8 L1080.6,60.5 L1090.7,57.1 L1100.0,54.8 L1109.7,53.1 L1125.7,51.3 L1132.0,51.0 L1154.7,50.6 L1178.1,51.6 L1201.7,54.0 L1225.3,57.5 L1250.7,62.3 L1273.5,67.7 L1292.2,72.8 L1313.5,79.7 L1328.5,85.2 L1342.3,91.0 L1344.1,91.2 L1344.8,90.5 L1345.1,89.1 L1345.0,40.5 L1344.7,38.6 L1343.5,37.1 L1335.8,33.7 L1325.2,29.7 L1302.5,22.2 L1287.3,18.1 L1270.2,14.0 L1250.2,10.0 L1225.0,6.0 L1209.6,4.1 L1188.0,2.1 L1166.6,1.0 L1148.2,0.8 L1137.8,1.1 L1116.6,2.3 L1098.7,4.1 L1083.8,6.1 L1062.2,10.0 L1047.6,13.5 L1035.6,17.0 L1026.7,20.0 L1016.2,24.2 L1005.1,29.6 L997.0,34.2 L991.2,38.1 L983.3,44.2 L976.8,50.5 Z" fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

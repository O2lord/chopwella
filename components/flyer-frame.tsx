// The flyer's border and food doodles, fixed around the page. Purely decorative.
const corners = [
  "left-0 top-0",
  "right-0 top-0 -scale-x-100",
  "bottom-0 right-0 -scale-x-100 -scale-y-100",
  "bottom-0 left-0 -scale-y-100",
];

// Traced from the flyer's corner: the top run of scrolls, then the side run.
const scroll =
  "M212 168C224 190 182 200 182 162C184 128 222 120 256 128C310 142 340 188 394 190C432 192 448 162 440 140C430 114 388 120 390 146C392 164 416 166 420 150" +
  "M270 166C296 164 322 182 330 206C302 210 276 192 270 166ZM306 128C322 126 340 136 352 146M462 150C480 126 522 114 536 138C548 162 514 176 504 154" +
  "M146 232C158 248 178 236 172 216C166 196 128 192 112 220C96 258 118 298 136 330C156 364 178 390 172 424C164 466 112 476 108 438C106 406 148 398 148 428C148 440 136 446 128 440" +
  "M146 288C172 298 190 322 188 350C164 340 148 318 146 288ZM122 340C122 358 126 372 132 386M144 478C124 496 102 524 112 546C124 566 152 552 140 538C134 532 126 536 128 544";

const tall = { box: "0 0 48 128", size: "h-36 w-14" };
const small = { box: "0 0 48 48", size: "h-14 w-14" };
const spoon = { ...tall, d: "M24 4c-8 0-12 9-12 18s5 15 10 16l-2 80c0 8 8 8 8 0l-2-80c5-1 10-7 10-16S32 4 24 4zM18 20c0 6 2 10 5 12" };
const fork = { ...tall, d: "M13 4v26c0 7 4 10 9 11l-2 77c0 8 8 8 8 0l-2-77c5-1 9-4 9-11V4M20 4v24M28 4v24" };
const spatula = { box: "0 0 64 128", size: "h-28 w-14", d: "M12 8Q12 4 17 4H47Q52 4 52 8L49 40Q48 48 40 52Q36 55 36 64V118Q36 124 32 124T28 118V64Q28 55 24 52Q16 48 15 40ZM23 14v24M32 14v24M41 14v24" };
const tomato = { ...small, d: "M24 14c-12-5-20 3-20 13s9 17 20 17 20-7 20-17-8-18-20-13zM24 14l-9-3 7 6-3 6 7-5 8 4-3-6 8-4-11 2-1-8" };
const leaf = { box: "0 0 60 60", size: "h-14 w-14", d: "M44 44C34 40 26 32 24 22C36 24 44 32 44 44ZM44 44C30 46 16 42 8 32C22 28 36 32 44 44ZM44 44C38 32 38 18 44 6C52 18 52 32 44 44ZM44 44l12 10" };
const dots = { ...small, d: "M8 8a3 3 0 1 0 .1 0M34 22a2 2 0 1 0 .1 0M16 38a1.5 1.5 0 1 0 .1 0" };

// `full` is for screens without the header and sidebar.
export function FlyerFrame({ full = false }: { full?: boolean }) {
  const inset = full ? "inset-2" : "bottom-[calc(3.75rem+env(safe-area-inset-bottom)+var(--badge-space,0px))] left-1 right-1 top-[4.25rem] md:right-2 md:top-[4.5rem] md:bottom-2 md:left-[14.5rem]";
  const left = full ? "left-8" : "left-[16rem]";
  // They sit in the side margins, so they only show on screens wide enough to have margins.
  const doodles = [
    { ...spoon, place: `${left} top-[25%] -rotate-[25deg]` },
    { ...leaf, place: `${left} top-[47%] -rotate-[15deg]` },
    { ...fork, place: `${left} top-[64%] rotate-[20deg]` },
    { ...spatula, place: "right-8 top-[24%] rotate-[225deg]" },
    { ...dots, place: "right-16 top-[39%]" },
    { ...tomato, place: "right-8 top-[47%] rotate-[10deg]" },
    { ...spoon, size: "h-28 w-14", place: "right-12 top-[60%] -rotate-[40deg]" },
    { ...leaf, place: "right-10 top-[77%]" },
  ];

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30">
      <div className={`menu-frame fixed ${inset}`}>
        <div className="menu-frame-inner" />
        {corners.map((corner) => (
          <svg key={corner} viewBox="0 0 112 112" className={`menu-corner ${corner}`}>
            <g transform="translate(-7.4 -9.8) scale(.2)">
              {/* Only the scoop: its short ends overlap the straight lines drawn in CSS. */}
              <path className="menu-corner-outer" d="M170 54H158C158 120 108 171 42 171V183" />
              <path className="menu-corner-scroll" d={scroll} />
            </g>
          </svg>
        ))}
      </div>
      {doodles.map((u) => (
        <svg key={u.place} viewBox={u.box} className={`absolute hidden fill-none stroke-foreground opacity-20 min-[1440px]:block ${u.size} ${u.place}`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d={u.d} />
        </svg>
      ))}
    </div>
  );
}

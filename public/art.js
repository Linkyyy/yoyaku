const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
function art(s) {
  const basket = s === "篮球",
    ping = s === "乒乓球",
    outside = basket || s === "足球" || s === "网球";
  const [wall, light, floor, paint, shade] = basket
    ? ["#78b8ed", "#fff7dc", "#e79668", "#537db1", "#324771"]
    : ping
      ? ["#5666ab", "#a4d8fa", "#ca5651", "#207ec2", "#222f65"]
      : outside
        ? ["#9fd8ed", "#fff", "#448e68", "#62ad68", "#184d45"]
        : ["#318d82", "#b9ede5", "#59b998", "#268d71", "#105858"];
  return `<svg class="art" viewBox="0 0 480 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<rect width="480" height="220" fill="${wall}"/>
${
  outside
    ? `<path fill="white" opacity=".86" d="M0 74Q26 60 46 63Q74 25 98 56Q114 52 141 68L220 75ZM300 37Q322 26 351 25Q375 3 404 24L480 35Z"/>
${repeat(18, (i) => `<g transform="translate(${i * 29} ${42 + ((i * 73) % 56)})"><rect width="33" height="90" fill="${i % 2 ? "#7498be" : "#95b6cb"}"/><path d="M0 0h8v90H0" fill="#dfe7ee"/>${repeat(6, (j) => `<path stroke="#456b99" stroke-width="3" d="M12 ${j * 8 + 5}h17"/>`)}</g>`)}
${repeat(32, (i) => `<circle cx="${i * 16}" cy="${120 - ((i * 37) % 25)}" r="24" fill="${["#225859", "#407b54", "#74a656"][i % 3]}"/>`)}
<path d="M0 92H480M0 122H480" stroke="#254456" stroke-width="3"/>
${repeat(60, (i) => `<path d="M${i * 8} 88v50" stroke="#233552" stroke-width="${i % 6 ? 0.6 : 3}"/>`)}`
    : `<path fill="${shade}" d="M0 0H480V22L280 64H0"/>
${repeat(8, (i) => `<path d="M${i * 105 - 160} 0L${i * 45 + 22} 62V126" stroke="${wall}" stroke-width="6" fill="none"/><path stroke="white" stroke-width="4" d="M${i * 105 - 160} 16h55M${i * 65 - 60} 44h32"/>`)}
${repeat(15, (i) => `<rect x="${i * 36 - 8}" y="65" width="32" height="30" fill="${light}"/><path fill="#fff" opacity=".6" d="M${i * 36 - 8} 65h30l-30 25z"/><path stroke="${shade}" d="M${i * 36 - 8} 78h34m-16 -14v32"/>`)}
<path fill="${shade}" d="M0 100H480V140H0"/>
${repeat(18, (i) => `<path stroke="${wall}" d="M${i * 30} 100v29"/>`)}
<text x="232" y="120" fill="white" opacity=".8" font-family="Arial" font-style="italic" font-weight="900" font-size="16" letter-spacing="3">YOYAKU</text>`
}
<path fill="${floor}" d="M0 132H480V220H0"/>
<g fill="${paint}" stroke="#fffbe6" stroke-width="2">
<path d="M122 137H387L515 216H-81Z"/>
${basket ? '<path fill="#da7450" d="M275 138h80l62 46h-144Z"/><ellipse cx="345" cy="184" rx="73" ry="18" fill="none"/>' : '<path d="M42 169H438M248 137L191 220M-29 196H484M99 146H401" fill="none"/>'}
</g><path fill="${shade}" opacity=".29" d="M0 132H100L0 171M480 137L156 220H260L480 168M480 180L333 220H480"/>
${
  basket
    ? `<path d="M372 151V59L311 47" fill="none" stroke="#233654" stroke-width="12"/><path d="M250 22L352 32V96L250 84Z" fill="#fffbe8" stroke="#1d3458" stroke-width="5"/><path fill="none" stroke="#e05830" stroke-width="4" d="M285 74V49l38 4v25Z"/><path d="M263 76l11 34h20l13-34m-39 10l25 24m-18-31l22 22m2-22l-25 30m14-30l-17 19" stroke="white" stroke-width="2" fill="none"/><ellipse cx="284" cy="76" rx="24" ry="4" fill="none" stroke="#ce451f" stroke-width="5"/>`
    : ping
      ? `${[0, 1, 2].map((i) => `<g transform="translate(${[-128, 330, 39][i]} ${[117, 123, 135][i]}) scale(${i === 2 ? 1 : 0.6})"><path d="M57 84V36H297V84M95 50V5H254V57" stroke="#181f3c" stroke-width="10" fill="none"/><path fill="#172455" d="M0 45H360V58H0Z"/><path fill="#218add" stroke="white" stroke-width="3" d="M76 0H261L360 45H0ZM168 0L180 45"/><path fill="#152349" stroke="#fafafa" stroke-width="2" d="M31 0H320V20H31Z"/></g>`).join("")}`
      : `<path d="M40 174V102M440 174V102" stroke="#192a39" stroke-width="5"/><rect x="40" y="105" width="400" height="34" fill="#182336" opacity=".52"/>${repeat(80, (i) => `<path d="M${i * 5 + 40} 105v34" stroke="#101b2a" opacity=".4"/>`)}${repeat(7, (i) => `<path d="M40 ${105 + i * 5}h400" stroke="#101b2a" opacity=".6"/>`)}<path d="M40 105H440" stroke="white" stroke-width="4"/>`
}
</svg>`;
}

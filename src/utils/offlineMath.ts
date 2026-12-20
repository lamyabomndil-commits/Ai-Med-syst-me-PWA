/**
 * Deterministic, safe, zero-eval local math solver for offline study.
 * Handles linear equations, quadratic equations, absolute value equations,
 * and arithmetic/scientific expressions when internet connectivity is unavailable.
 */

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const rounded = Math.abs(value) < 1e-10 ? 0 : Number(value.toFixed(6));
  return String(rounded).replace(/\.0+$/, "");
}

function normalizeInput(raw: string): string {
  return raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−|–|—/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/,/g, ".")
    .replace(/√\s*\(([^)]+)\)/g, "sqrt($1)")
    .replace(/√\s*([0-9.]+)/g, "sqrt($1)")
    .replace(/π/g, "pi")
    .replace(/\s+/g, " ")
    .trim();
}

function isProbablyFrench(text: string): boolean {
  const ar = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const lat = text.match(/[a-zA-ZÀ-ÿ]/g)?.length ?? 0;
  return lat > ar && lat > 3;
}

/**
 * Safe recursive-descent math expression parser (no eval / new Function).
 */
function safeEvaluate(exprRaw: string): number | null {
  const expr = exprRaw.replace(/\s+/g, "").toLowerCase();
  if (!expr || !/^[0-9+\-*/^().a-z]+$/.test(expr)) return null;

  let pos = 0;

  function peek(): string {
    return expr[pos] ?? "";
  }

  function consume(expected?: string): string {
    const ch = expr[pos] ?? "";
    if (expected && ch !== expected) {
      throw new Error("unexpected token");
    }
    pos += 1;
    return ch;
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === "*" || peek() === "/") {
      const op = consume();
      const right = parsePower();
      if (op === "/") {
        if (Math.abs(right) < 1e-15) throw new Error("division by zero");
        val /= right;
      } else {
        val *= right;
      }
    }
    return val;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === "^") {
      consume("^");
      const exponent = parsePower();
      base = Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === "+") {
      consume("+");
      return parseUnary();
    }
    if (peek() === "-") {
      consume("-");
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const ch = peek();
    if (ch === "(") {
      consume("(");
      const val = parseExpression();
      consume(")");
      return val;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (/[0-9.]/.test(peek())) {
        numStr += consume();
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) throw new Error("invalid number");
      return parsed;
    }

    if (/[a-z]/.test(ch)) {
      let ident = "";
      while (/[a-z]/.test(peek())) {
        ident += consume();
      }
      if (ident === "pi") return Math.PI;
      if (ident === "e") return Math.E;

      consume("(");
      const arg = parseExpression();
      consume(")");

      switch (ident) {
        case "sqrt":
          if (arg < 0) throw new Error("negative sqrt");
          return Math.sqrt(arg);
        case "abs":
          return Math.abs(arg);
        case "sin":
          return Math.sin(arg);
        case "cos":
          return Math.cos(arg);
        case "tan":
          return Math.tan(arg);
        case "ln":
          if (arg <= 0) throw new Error("non-positive ln");
          return Math.log(arg);
        case "log":
          if (arg <= 0) throw new Error("non-positive log");
          return Math.log10(arg);
        case "exp":
          return Math.exp(arg);
        default:
          throw new Error("unknown function");
      }
    }

    throw new Error("unexpected char");
  }

  try {
    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

function parseCoeff(token: string): number {
  const clean = token.replace(/\s+/g, "");
  if (clean === "" || clean === "+") return 1;
  if (clean === "-") return -1;
  const val = Number(clean);
  return Number.isFinite(val) ? val : NaN;
}

/**
 * Extracts quadratic / linear polynomial coefficients (a·x² + b·x + c) from a clean side string.
 */
function parsePolySide(sideRaw: string): { a: number; b: number; c: number } | null {
  const side = sideRaw.replace(/\s+/g, "").replace(/\*/g, "");
  if (!side || !/^[0-9xX.+\-^]+$/.test(side)) return null;

  const normalized = side.replace(/X/g, "x");
  // Split into signed terms
  const terms = normalized.match(/[+-]?[^+-]+/g);
  if (!terms) return null;

  let a = 0;
  let b = 0;
  let c = 0;

  for (const term of terms) {
    if (term.includes("x^2")) {
      const coeffStr = term.replace("x^2", "");
      const val = parseCoeff(coeffStr);
      if (Number.isNaN(val)) return null;
      a += val;
    } else if (term.includes("x")) {
      if (term.includes("^")) return null;
      const coeffStr = term.replace("x", "");
      const val = parseCoeff(coeffStr);
      if (Number.isNaN(val)) return null;
      b += val;
    } else {
      const val = Number(term);
      if (!Number.isFinite(val)) return null;
      c += val;
    }
  }

  return { a, b, c };
}

function trySolveEquation(rawInput: string, french: boolean): string | null {
  // Isolate equation substring if surrounded by short Arabic/French instructions
  const normalized = normalizeInput(rawInput);
  const eqMatch = normalized.match(/([0-9xX|().+\-*/^\s]+=[0-9xX|().+\-*/^\s]+)/);
  if (!eqMatch) return null;

  const eq = eqMatch[1].trim();
  const parts = eq.split("=");
  if (parts.length !== 2) return null;

  const leftRaw = parts[0].trim();
  const rightRaw = parts[1].trim();

  // Case 1: Absolute value equation |ax + b| = c
  const absMatch = leftRaw.match(/^\|\s*([^|]+)\s*\|$/);
  if (absMatch) {
    const inner = parsePolySide(absMatch[1]);
    const rhsVal = safeEvaluate(rightRaw);
    if (inner && inner.a === 0 && inner.b !== 0 && rhsVal !== null) {
      const a = inner.b;
      const b = inner.c;
      const c = rhsVal;

      if (c < 0) {
        return french
          ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Equation : $|${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}| = ${formatNum(c)}$\n- Comme une valeur absolue est toujours **positive ou nulle** et $${formatNum(c)} < 0$, cette équation n'admet aucune solution dans $\\mathbb{R}$.\n- **Conclusion :** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nNe tentez jamais de résoudre $|A| = c$ lorsque $c < 0$ : l'ensemble des solutions est immédiatement vide.`
          : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- المعادلة: $|${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}| = ${formatNum(c)}$\n- بما أن القيمة المطلقة دائماً موجبة أو منعدمة، والطرف الثاني سالب ($${formatNum(c)} < 0$)، فالمعادلة مستحيلة في $\\mathbb{R}$.\n- **النتيجة:** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة\nلا تفتح القيمة المطلقة إلى حالتين إذا كان الطرف الثاني سالباً؛ تحقق من الإشارة أولاً قبل الحساب.`;
      }

      const x1 = (c - b) / a;
      const x2 = (-c - b) / a;
      const solutions = Math.abs(x1 - x2) < 1e-10 ? `{ ${formatNum(x1)} }` : `{ ${formatNum(x1)} ; ${formatNum(x2)} }`;

      return french
        ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- $|${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}| = ${formatNum(c)}$\n- Comme $${formatNum(c)} \\ge 0$, on a deux cas :\n  - $${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))} = ${formatNum(c)} \\implies x_1 = ${formatNum(x1)}$\n  - $${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))} = ${formatNum(-c)} \\implies x_2 = ${formatNum(x2)}$\n- **Vérification :** $|${formatNum(a)}(${formatNum(x1)}) + (${formatNum(b)})| = ${formatNum(Math.abs(a * x1 + b))}$\n- **Conclusion :** $S = ${solutions.replace(/\{|\}/g, (m) => (m === "{" ? "\\{" : "\\}"))}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nL'oubli du second cas négatif ($A = -c$) fait perdre la moitié des points dans un contrôle.`
        : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- $|${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}| = ${formatNum(c)}$\n- بما أن $${formatNum(c)} \\ge 0$ نميز حالتين:\n  - $${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))} = ${formatNum(c)} \\implies x_1 = ${formatNum(x1)}$\n  - $${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))} = ${formatNum(-c)} \\implies x_2 = ${formatNum(x2)}$\n- **التحقق بالتعويض:** $|${formatNum(a)}(${formatNum(x1)}) + (${formatNum(b)})| = ${formatNum(Math.abs(a * x1 + b))}$\n- **النتيجة:** $S = ${solutions.replace(/\{|\}/g, (m) => (m === "{" ? "\\{" : "\\}"))}$\n\n## تنبيه الفخاخ الشائعة\nتجنب نسيان الحالة السالبة ($A = -c$) عند إزالة رمز القيمة المطلقة.`;
    }
  }

  // Case 2: Linear or Quadratic equation
  const left = parsePolySide(leftRaw);
  const right = parsePolySide(rightRaw);
  if (!left || !right) return null;

  const a = left.a - right.a;
  const b = left.b - right.b;
  const c = left.c - right.c;

  // Linear equation bx + c = 0
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) {
      return Math.abs(c) < 1e-12
        ? french
          ? `*(Mode hors ligne — Solveur mathématique local)*\n\nL'équation est une identité toujours vraie : $S = \\mathbb{R}$.\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nNe confondez pas $0x = 0$ ($S = \\mathbb{R}$) avec $0x = k$ où $k \\neq 0$ ($S = \\varnothing$).`
          : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\nالمعادلة صحيحة لكل عدد حقيقي: $S = \\mathbb{R}$.\n\n## تنبيه الفخاخ الشائعة\nلا تخلط بين $0x = 0$ (حلها $\\mathbb{R}$) و$0x = k$ حيث $k \\neq 0$ (حلها $\\varnothing$).`
        : french
          ? `*(Mode hors ligne — Solveur mathématique local)*\n\nL'équation est impossible ($${formatNum(c)} = 0$) : $S = \\varnothing$.\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nVérifiez toujours les signes lors du passage d'un membre à l'autre.`
          : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\nالمعادلة مستحيلة ($${formatNum(c)} = 0$): $S = \\varnothing$.\n\n## تنبيه الفخاخ الشائعة\nتأكد دائماً من تغيير الإشارة عند نقل الحدود بين طرفي المعادلة.`;
    }
    const x = -c / b;
    const check = b * x + c;
    return french
      ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Forme réduite : $${formatNum(b)}x ${c >= 0 ? "+" : "-"} ${formatNum(Math.abs(c))} = 0$\n- Donc $${formatNum(b)}x = ${formatNum(-c)} \\implies x = \\frac{${formatNum(-c)}}{${formatNum(b)}} = ${formatNum(x)}$\n- **Vérification :** $${formatNum(b)}(${formatNum(x)}) + (${formatNum(c)}) = ${formatNum(check)}$\n- **Conclusion :** $S = \\{${formatNum(x)}\\}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nAttention à l'inversion du signe lors du déplacement du terme constant vers le second membre.`
      : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- بعد التبسيط: $${formatNum(b)}x ${c >= 0 ? "+" : "-"} ${formatNum(Math.abs(c))} = 0$\n- ومنه: $${formatNum(b)}x = ${formatNum(-c)} \\implies x = \\frac{${formatNum(-c)}}{${formatNum(b)}} = ${formatNum(x)}$\n- **التحقق بالتعويض:** $${formatNum(b)}(${formatNum(x)}) + (${formatNum(c)}) = ${formatNum(check)}$\n- **النتيجة:** $S = \\{${formatNum(x)}\\}$\n\n## تنبيه الفخاخ الشائعة\nانتبه لتغيير الإشارة عند نقل العدد الثابت، ولا تقسم قبل عزل الحد المحتوي على $x$.`;
  }

  // Quadratic equation ax² + bx + c = 0
  const delta = b * b - 4 * a * c;
  const eqLatex = `${formatNum(a)}x^2 ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}x ${c >= 0 ? "+" : "-"} ${formatNum(Math.abs(c))} = 0`;

  if (delta < -1e-12) {
    return french
      ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Forme réduite : $${eqLatex}$\n- Discriminant : $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(delta)} < 0$\n- Comme $\\Delta < 0$, l'équation n'admet aucune solution réelle.\n- **Conclusion :** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nAttention aux parenthèses dans $b^2$ lorsque $b < 0$ et au signe du produit $-4ac$.`
      : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- الشكل المبسط: $${eqLatex}$\n- المميز: $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(delta)} < 0$\n- بما أن $\\Delta < 0$، لا توجد حلول حقيقية في $\\mathbb{R}$.\n- **النتيجة:** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة\nتأكد من وضع الأقواس حول $b$ إذا كان سالباً عند حساب $b^2$ ومن إشارة $-4ac$.`;
  }

  if (Math.abs(delta) <= 1e-12) {
    const x0 = -b / (2 * a);
    const check = a * x0 * x0 + b * x0 + c;
    return french
      ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Forme réduite : $${eqLatex}$\n- Discriminant : $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = 0$\n- Solution double : $x_0 = \\frac{-b}{2a} = \\frac{${formatNum(-b)}}{${formatNum(2 * a)}} = ${formatNum(x0)}$\n- **Vérification :** $${formatNum(a)}(${formatNum(x0)})^2 + (${formatNum(b)})(${formatNum(x0)}) + (${formatNum(c)}) = ${formatNum(check)}$\n- **Conclusion :** $S = \\{${formatNum(x0)}\\}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nNe divisez pas par $2$ en oubliant le coefficient $a$ dans le dénominateur $2a$.`
      : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- الشكل المبسط: $${eqLatex}$\n- المميز: $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = 0$\n- الحل المزدوج: $x_0 = \\frac{-b}{2a} = \\frac{${formatNum(-b)}}{${formatNum(2 * a)}} = ${formatNum(x0)}$\n- **التحقق بالتعويض:** $${formatNum(a)}(${formatNum(x0)})^2 + (${formatNum(b)})(${formatNum(x0)}) + (${formatNum(c)}) = ${formatNum(check)}$\n- **النتيجة:** $S = \\{${formatNum(x0)}\\}$\n\n## تنبيه الفخاخ الشائعة\nلا تنسَ ضرب المقام في $a$ (أي القسمة على $2a$ وليس $2$ فقط).`;
  }

  const sqrtDelta = Math.sqrt(delta);
  const x1 = (-b - sqrtDelta) / (2 * a);
  const x2 = (-b + sqrtDelta) / (2 * a);
  const check1 = a * x1 * x1 + b * x1 + c;
  const check2 = a * x2 * x2 + b * x2 + c;

  return french
    ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Forme réduite : $${eqLatex}$\n- Discriminant : $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(delta)} > 0$\n- $\\sqrt{\\Delta} = ${formatNum(sqrtDelta)}$\n- Deux solutions réelles :\n  - $x_1 = \\frac{-b - \\sqrt{\\Delta}}{2a} = ${formatNum(x1)}$\n  - $x_2 = \\frac{-b + \\sqrt{\\Delta}}{2a} = ${formatNum(x2)}$\n- **Vérification :** en $x_1 \\to ${formatNum(check1)}$ ; en $x_2 \\to ${formatNum(check2)}$\n- **Conclusion :** $S = \\{${formatNum(x1)} ; ${formatNum(x2)}\\}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nVérifiez le signe de $-b$ et divisez tout le numérateur par $2a$ (et non seulement $\\sqrt{\\Delta}$).`
    : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- الشكل المبسط: $${eqLatex}$\n- المميز: $\\Delta = (${formatNum(b)})^2 - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(delta)} > 0$\n- $\\sqrt{\\Delta} = ${formatNum(sqrtDelta)}$\n- للمعادلة حلان حقيقيان مختلفان:\n  - $x_1 = \\frac{-b - \\sqrt{\\Delta}}{2a} = ${formatNum(x1)}$\n  - $x_2 = \\frac{-b + \\sqrt{\\Delta}}{2a} = ${formatNum(x2)}$\n- **التحقق بالتعويض:** عند $x_1 \\to ${formatNum(check1)}$ وعند $x_2 \\to ${formatNum(check2)}$\n- **النتيجة:** $S = \\{${formatNum(x1)} ; ${formatNum(x2)}\\}$\n\n## تنبيه الفخاخ الشائعة\nانتبه لإشارة $-b$ وتأكد من قسمة البسط كاملاً على $2a$ وليس الجذر وحده.`;
}

function trySolveAbsInequality(rawInput: string, french: boolean): string | null {
  const normalized = normalizeInput(rawInput)
    .replace(/≤|<=|⩽/g, "<=")
    .replace(/≥|>=|⩾/g, ">=");

  const match = normalized.match(/\|\s*([^|]+)\s*\|\s*(<=|>=|<|>)\s*([0-9.+\-*/^()sqrtpie\s]+)/);
  if (!match) return null;

  const inner = parsePolySide(match[1]);
  const op = match[2];
  const r = safeEvaluate(match[3].trim());
  if (!inner || inner.a !== 0 || inner.b === 0 || r === null) return null;

  const a = inner.b;
  const b = inner.c;
  const innerLatex = `${formatNum(a)}x ${b >= 0 ? "+" : "-"} ${formatNum(Math.abs(b))}`;
  const opLatex = op === "<=" ? "\\le" : op === ">=" ? "\\ge" : op;

  // r < 0 or (op === "<" and r <= 0)
  if (op === "<=" || op === "<") {
    if (r < 0 || (op === "<" && Math.abs(r) <= 1e-12)) {
      return french
        ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- Inéquation : $|${innerLatex}| ${opLatex} ${formatNum(r)}$\n- Une valeur absolue est toujours **positive ou nulle** ; elle ne peut donc pas vérifier cette inégalité.\n- **Conclusion :** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nVérifiez toujours le signe de $r$ avant d'encadrer : si $r < 0$ pour $|A| \\le r$ (ou $r \\le 0$ pour $|A| < r$), l'ensemble des solutions est vide.`
        : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- المتراجحة: $|${innerLatex}| ${opLatex} ${formatNum(r)}$\n- بما أن القيمة المطلقة دائماً موجبة أو منعدمة، لا يمكنها تحقيق هذه المتراجحة.\n- **النتيجة:** $S = \\varnothing$\n\n## تنبيه الفخاخ الشائعة\nتحقق دائماً من إشارة $r$ قبل الحصر: إذا كان $r < 0$ في $|A| \\le r$ (أو $r \\le 0$ في $|A| < r$) فمجموعة الحلول فارغة $\\varnothing$.`;
    }

    // -r <= ax + b <= r
    const rawLeft = (-r - b) / a;
    const rawRight = (r - b) / a;
    const low = Math.min(rawLeft, rawRight);
    const high = Math.max(rawLeft, rawRight);
    const openLeft = op === "<" ? "]" : "[";
    const openRight = op === "<" ? "[" : "]";
    const testX = (low + high) / 2;
    const testVal = Math.abs(a * testX + b);

    return french
      ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- $|${innerLatex}| ${opLatex} ${formatNum(r)} \\iff ${formatNum(-r)} ${opLatex} ${innerLatex} ${opLatex} ${formatNum(r)}$\n- En isolant $x$ ${a < 0 ? "(attention : division par un nombre négatif, on inverse les bornes)" : ""} :\n  $$${formatNum(low)} ${opLatex} x ${opLatex} ${formatNum(high)}$$\n- **Vérification :** pour $x = ${formatNum(testX)}$, $|${formatNum(a)}(${formatNum(testX)}) + (${formatNum(b)})| = ${formatNum(testVal)} ${opLatex} ${formatNum(r)}$ (vrai).\n- **Conclusion :** $S = ${openLeft}${formatNum(low)} ; ${formatNum(high)}${openRight}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nRespectez les crochets (${op === "<" ? "ouverts car inégalité stricte" : "fermés car inégalité large"})${a < 0 ? " et pensez à inverser le sens des inégalités lors de la division par un nombre négatif" : ""}.`
      : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- $|${innerLatex}| ${opLatex} ${formatNum(r)} \\iff ${formatNum(-r)} ${opLatex} ${innerLatex} ${opLatex} ${formatNum(r)}$\n- بعد عزل $x$ ${a < 0 ? "(انتبه: القسمة على عدد سالب تعكس ترتيب الحدين)" : ""}:\n  $$${formatNum(low)} ${opLatex} x ${opLatex} ${formatNum(high)}$$\n- **التحقق بالتعويض:** من أجل $x = ${formatNum(testX)}$ نجد $|${formatNum(a)}(${formatNum(testX)}) + (${formatNum(b)})| = ${formatNum(testVal)} ${opLatex} ${formatNum(r)}$ (محققة).\n- **النتيجة:** $S = ${openLeft}${formatNum(low)} ; ${formatNum(high)}${openRight}$\n\n## تنبيه الفخاخ الشائعة\nانتبه لنوع الأقواس (${op === "<" ? "مفتوحة لأن المتراجحة قطعية" : "مغلقة لأن المتراجحة غير قطعية"})${a < 0 ? " ولعكس الترتيب عند القسمة على عدد سالب" : ""}.`;
  }

  // Cases >= and >
  if (r < 0) {
    return french
      ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- $|${innerLatex}| ${opLatex} ${formatNum(r)}$ est toujours vérifiée car une valeur absolue est $\\ge 0 > ${formatNum(r)}$.\n- **Conclusion :** $S = \\mathbb{R}$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nNe confondez pas $|A| \\ge r$ avec $r < 0$ ($S = \\mathbb{R}$) et $|A| \\le r$ avec $r < 0$ ($S = \\varnothing$).`
      : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- المتراجحة $|${innerLatex}| ${opLatex} ${formatNum(r)}$ محققة دائماً لأن القيمة المطلقة موجبة أو منعدمة.\n- **النتيجة:** $S = \\mathbb{R}$\n\n## تنبيه الفخاخ الشائعة\nلا تخلط بين $|A| \\ge r$ مع $r < 0$ (حلها $\\mathbb{R}$) و$|A| \\le r$ مع $r < 0$ (حلها $\\varnothing$).`;
  }

  const raw1 = (-r - b) / a;
  const raw2 = (r - b) / a;
  const low = Math.min(raw1, raw2);
  const high = Math.max(raw1, raw2);
  const leftBracket = op === ">" ? "[" : "]";
  const rightBracket = op === ">" ? "]" : "[";

  return french
    ? `*(Mode hors ligne — Solveur mathématique local)*\n\n## Résolution\n\n- $|${innerLatex}| ${opLatex} ${formatNum(r)} \\iff ${innerLatex} ${op === ">=" ? "\\le" : "<"} ${formatNum(-r)}$ ou $${innerLatex} ${opLatex} ${formatNum(r)}$\n- **Conclusion :** $S = ]-\\infty ; ${formatNum(low)}${leftBracket} \\cup ${rightBracket}${formatNum(high)} ; +\\infty[$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nPour $|A| \\ge r$ ou $|A| > r$, la solution est une **réunion** de deux intervalles extérieurs, jamais un seul intervalle.`
    : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## الحل\n\n- $|${innerLatex}| ${opLatex} ${formatNum(r)} \\iff ${innerLatex} ${op === ">=" ? "\\le" : "<"} ${formatNum(-r)}$ أو $${innerLatex} ${opLatex} ${formatNum(r)}$\n- **النتيجة:** $S = ]-\\infty ; ${formatNum(low)}${leftBracket} \\cup ${rightBracket}${formatNum(high)} ; +\\infty[$\n\n## تنبيه الفخاخ الشائعة\nفي $|A| \\ge r$ أو $|A| > r$ يكون الحل **اتحاد مجالين** خارجيين وليس مجالاً واحداً.`;
}

/**
 * Tries to answer deterministic math calculations, equations, or abs inequalities offline.
 * Returns null if the prompt requires full cloud AI (photos, essays, proofs, physics reasoning).
 */
export function solveMathOffline(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const french = isProbablyFrench(trimmed);

  // 1. Try absolute value inequalities (|ax+b| ≤ r, <, ≥, >)
  const absIneqResult = trySolveAbsInequality(trimmed, french);
  if (absIneqResult) return absIneqResult;

  // 2. Try equations (linear, quadratic, absolute value)
  const equationResult = trySolveEquation(trimmed, french);
  if (equationResult) return equationResult;

  // 3. Try direct arithmetic / scientific calculation
  const normalized = normalizeInput(trimmed).replace(/[=?؟]+$/g, "").trim();
  if (/^[0-9+\-*/^().\s]+$/.test(normalized) || /^(sqrt|abs|sin|cos|tan|ln|log|exp)\b/i.test(normalized)) {
    const value = safeEvaluate(normalized);
    if (value !== null) {
      return french
        ? `*(Mode hors ligne — Calculateur local vérifié)*\n\n## Résultat\n\n$$${normalized} = ${formatNum(value)}$$\n\n## تنبيه الفخاخ الشائعة — Pièges à éviter\nRespectez la priorité des opérations : parenthèses, puissances, multiplications/divisions, puis additions/soustractions.`
        : `*(وضع عدم الاتصال — حاسبة رياضية محلية)*\n\n## النتيجة المباشرة\n\n$$${normalized} = ${formatNum(value)}$$\n\n## تنبيه الفخاخ الشائعة\nاحترم أولوية العمليات: الأقواس ثم الأسس ثم الضرب والقسمة ثم الجمع والطرح.`;
    }
  }

  return null;
}

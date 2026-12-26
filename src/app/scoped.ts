/** css that was written for a page of its own, so it only counts inside one box. fonts and movements can't live in there.
    a build squeezes the css, so there may be no spaces in it */
export function scoped(css: string, box: string) {
  const out: string[] = [], rest = css.replace(/@(font-face|keyframes [\w-]+)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, (all) => (out.push(all), ''))
  return `${out.join('\n')}\n@scope (${box}) {\n${rest.replace(/:root/g, ':scope').replace(/html,\s*body,\s*#root/g, ':scope')}\n}`
}

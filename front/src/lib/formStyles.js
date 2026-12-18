/** Classes partagées des champs de formulaire (tokens du design system uniquement). */
export const inputClass =
  'h-12 w-full rounded-xl border bg-surface pl-11 pr-4 text-[15px] text-fg placeholder:text-muted/60 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/20'

export function borderFor(error) {
  return error ? 'border-red-500' : 'border-line'
}

import Select from '../../components/Select.jsx';

/**
 * The dropdown for the whole Kamdhenu portal — the shared searchable `Select`,
 * sized to sit beside an `.input`.
 *
 * **Every dropdown here is this one; there are no native `<select>`s left.** A
 * native list cannot be typed past, which is unusable on the lists this ERP
 * actually has — 57 equipment, hundreds of materials, a work-order picker that
 * grows for ever. Rather than convert the long ones and leave the short ones
 * native, all of them go through here: two dropdowns that look and behave
 * differently in the same filter drawer is worse than a search box over three
 * options.
 *
 * **⚠️ AN EMPTY-VALUE OPTION IS NOT OPTIONAL ON A FILTER.** A native `<select>`
 * clears itself because "All sites" is a real `<option value="">` the user can
 * pick again. `Select` shows `placeholder` when the value matches no option,
 * but a placeholder is not selectable — so a filter converted without keeping
 * `{ value: '', label: 'All sites' }` in `options` can be set and never unset.
 * Pass the empty option; `placeholder` is only the never-chosen fallback.
 *
 * The wrapper exists for `kerp-sel` alone: `.sel__btn` is 44px and `.input` is
 * 50px, so a call site that forgot the class would render visibly short of the
 * fields beside it — one place to get it right, not thirty.
 */
export default function KamdhenuSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select…',
  disabled = false,
  searchable = true,
}) {
  return (
    <Select
      className="kerp-sel"
      value={value ?? ''}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      disabled={disabled}
      searchable={searchable}
    />
  );
}

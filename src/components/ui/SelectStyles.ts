import { StylesConfig } from 'react-select'

export const customSelectStyles: StylesConfig<any, boolean> = {
  control: (base, state) => ({
    ...base,
    borderColor: state.isFocused ? 'var(--brand21)' : 'var(--edge, #dce4de)',
    borderRadius: '0.9rem',
    fontSize: '0.875rem',
    minHeight: '44px',
    boxShadow: state.isFocused ? '0 0 0 1px var(--brand21)' : 'none',
    '&:hover': { borderColor: 'var(--brand21)' },
    backgroundColor: 'var(--field, #ffffff)'
  }),
  input: base => ({ ...base, color: "inherit" }),
  menu: (base) => ({
    ...base,
    backgroundColor: "var(--surface, white)",
    borderRadius: '0.9rem',
    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
    zIndex: 50,
    fontSize: '0.875rem',
    overflow: 'hidden'
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? 'var(--brand21)'
      : state.isFocused
      ? 'var(--tint, #e4f4ec)'
      : 'transparent',
    color: state.isSelected ? '#ffffff' : 'var(--foreground, #18271e)',
    cursor: 'pointer',
    '&:active': { backgroundColor: 'var(--deep21)' }
  }),
  singleValue: (base) => ({
    ...base,
    color: 'var(--foreground, #18271e)',
    fontWeight: 500
  }),
  placeholder: (base) => ({
    ...base,
    color: 'var(--secondary, #65736a)'
  })
}

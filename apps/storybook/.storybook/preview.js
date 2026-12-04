// Browser tests run axe independently; the Storybook panel supports manual runs.
export default {
  initialGlobals: { a11y: { manual: true } },
}

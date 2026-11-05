/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'A1-domain-imports-no-layer',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(components|pipeline|editing|stores)/' },
    },
    {
      name: 'A1-editing-imports-only-domain',
      severity: 'error',
      from: { path: '^src/editing/' },
      to: { path: '^src/(components|pipeline|stores)/' },
    },
    {
      name: 'A1-pipeline-below-components',
      severity: 'error',
      from: { path: '^src/pipeline/' },
      to: { path: '^src/components/' },
    },
    {
      name: 'A1-A3-stores-are-state-only',
      severity: 'error',
      from: { path: '^src/stores/' },
      to: { path: '^src/(components|pipeline|editing)/' },
    },
    {
      name: 'A2-react-only-in-components',
      severity: 'error',
      from: { path: '^src/(pipeline|editing|domain|stores)/' },
      to: { path: 'node_modules/(react|react-dom)/' },
    },
    {
      name: 'A5-no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: { extensions: ['.js', '.jsx', '.ts', '.tsx'] },
  },
}

# BODYVERSE implementation plan

## Product experience
- Replace the home placeholder with a polished BODYVERSE dashboard following the supplied dark medical-tech references, including responsive navigation and seven usable areas: Dashboard, Digital Twin, Daily Log, AI Insights, Trends & Reports, Goals, and Settings.
- Build the interactive dashboard with health metrics, trend visualizations, and demo activity; add a lifestyle log for sleep, steps, hydration, food, exercise, screen time, and stress.
- Create a selectable six-system anatomy viewer using lightweight, licensed 3D assets; show system-specific context and lifestyle insights without presenting estimates as diagnoses.
- Implement the rule-based insight engine and demo persistence in the browser, with sample data, no external API keys, and no backend requirement.

## Technical approach
- Use the existing TanStack Start and Tailwind v4 setup, semantic design tokens, Recharts, and React Three Fiber on the anatomy screen only.
- Keep calculations and local-data behavior in focused TypeScript modules; add targeted tests for user-facing rules.
- Add unique metadata to every page, then verify the key screens and mobile layout in the running preview.

// Loaded only when a reply contains `$`. Parses $…$ / $$…$$ into math nodes; without
// KaTeX (Math rendering off) they show as their source in a code span.
import remarkMath from 'remark-math';

export { remarkMath };

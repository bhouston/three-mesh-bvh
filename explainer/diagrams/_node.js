// What the diagrams of the quantized node and of the sort share.

import { C, text as plain } from '../shared/draw.js';

// A line of text whose `fill` holds: `.dg text` of explainer.css sets the fill of every text, and a rule
// of a style sheet wins over the `fill` attribute that draw.js writes. An inline style wins over the rule.
export const text = ( x, y, content, opts = {} ) => plain( x, y, content, { ...opts, style: `fill: ${ opts.fill ?? C.ink }` } );

// The 64 bytes of a node before, in words of 4 bytes, for `strip`.
export const OLD_NODE = [
	{ n: 6, label: 'left child box', sub: '6 floats', color: C.sun },
	{ n: 6, label: 'right child box', sub: '6 floats', color: C.bounce },
	{ n: 1, label: [ 'right', 'child' ], color: C.violet },
	{ n: 1, label: [ 'split', 'axis' ], color: C.good },
	{ n: 2, label: 'unused', color: C.faint },
];

// The 64 bytes of a node after: the boxes of four children, a word per side, and their references.
export const NEW_NODE = [
	{ n: 3, label: 'origin', sub: '3 floats', color: C.sun },
	{ n: 1, label: 'exp', sub: 'steps', color: C.sun },
	{ n: 1, label: [ 'min', 'x' ], color: C.bounce },
	{ n: 1, label: [ 'min', 'y' ], color: C.bounce },
	{ n: 1, label: [ 'min', 'z' ], color: C.bounce },
	{ n: 1, label: [ 'max', 'x' ], color: C.bounce },
	{ n: 1, label: [ 'max', 'y' ], color: C.bounce },
	{ n: 1, label: [ 'max', 'z' ], color: C.bounce },
	{ n: 4, label: 'child references, low', sub: '4 × 32 bits', color: C.violet },
	{ n: 2, label: 'high', sub: '4 × 16 bits', color: C.violet },
];

// The bits of a float, as the GPU reinterprets them.
export const floatBits = ( value ) => new Uint32Array( new Float32Array( [ value ] ).buffer )[ 0 ];
export const hex = ( bits ) => '0x' + ( bits >>> 0 ).toString( 16 ).toUpperCase().padStart( 8, '0' );

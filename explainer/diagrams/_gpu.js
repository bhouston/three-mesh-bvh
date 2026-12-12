// What the diagrams of "What a GPU wants" share: the steps of a warp, and the timeline of one thread.

import { C, group, rect, text } from '../shared/draw.js';

/**
 * A warp over time as a grid: a thread across, a step down. A cell is busy (green) unless `idle( lane, step )`,
 * and then it waits (red, class "idle"). Step `s` is <g id="<id>-s<s>" class="step">.
 */
export function lanes( x, y, w, h, count, steps, { id, idle = () => false, gap = 6 } = {} ) {

	const cw = w / count, ch = h / steps;

	return group( id, Array.from( { length: steps }, ( _, s ) => group( `${ id }-s${ s }`, Array.from( { length: count }, ( _, l ) => idle( l, s )
		? rect( x + l * cw + gap / 2, y + s * ch + gap / 2, cw - gap, ch - gap, { cls: 'idle', fill: C.warn, 'fill-opacity': 0.14, stroke: C.warn, sw: 2, rx: 4, dash: '5 4' } )
		: rect( x + l * cw + gap / 2, y + s * ch + gap / 2, cw - gap, ch - gap, { fill: C.good, 'fill-opacity': 0.85, rx: 4 } ) ), { cls: 'step' } ) ) );

}

/**
 * One thread over time: short blocks of work (green) with a wait for memory (red) between them, `waits` times.
 * The blocks are <g id="<id>-work<i>"> and <g id="<id>-wait<i>">. `label` is written in the waits: one string, or one per wait.
 *
 * @returns {{svg: string, workX: function(number): number, waitX: function(number): number, w: number}}
 */
export function thread( x, y, h, waits, workW, waitW, { id, label, size = 28 } = {} ) {

	const workX = ( i ) => x + i * ( workW + waitW ), waitX = ( i ) => workX( i ) + workW;
	const blocks = [];

	for ( let i = 0; i <= waits; i ++ ) {

		blocks.push( group( `${ id }-work${ i }`, rect( workX( i ) + 2, y, workW - 4, h, { fill: C.good, rx: 5 } ) ) );

		if ( i < waits ) blocks.push( group( `${ id }-wait${ i }`, [
			rect( waitX( i ) + 2, y, waitW - 4, h, { fill: C.warn, 'fill-opacity': 0.16, stroke: C.warn, sw: 2.5, rx: 5 } ),
			label ? text( waitX( i ) + waitW / 2, y + h / 2 + size * 0.36, Array.isArray( label ) ? label[ i ] : label, { size, weight: 700, anchor: 'middle', fill: C.warn } ) : '',
		], { cls: 'wait' } ) );

	}

	return { svg: group( id, blocks ), workX, waitX, w: waits * ( workW + waitW ) + workW };

}

// A small square of a color and what it stands for, for a legend. Its text starts at x + 38.
export const key = ( x, y, fill, label, { idle = false } = {} ) => [
	rect( x, y - 22, 26, 26, idle ? { fill, 'fill-opacity': 0.14, stroke: fill, sw: 2, rx: 4, dash: '5 4' } : { fill, 'fill-opacity': 0.85, rx: 4 } ),
	text( x + 38, y, label, { size: 26, fill: C.dim } ),
];

/**
 * The warp as a small picture that comes back through the video: the grid of `lanes` in the frame of gpu-1,
 * named above it, or to its left with `side: true`. Its steps are <g id="<id>-grid-s<s>" class="step">.
 */
export function warp( x, y, w, h, { id, label = 'one warp', side = false, count = 16, steps = 4, idle, gap = 6 } = {} ) {

	return group( id, [
		rect( x - 10, y - 10, w + 20, h + 20, { fill: C.ground, stroke: C.sun, sw: 3, rx: 12 } ),
		side ? text( x - 28, y + h / 2 + 9, label, { size: 26, weight: 700, anchor: 'end', fill: C.sun } ) : text( x - 10, y - 26, label, { size: 26, weight: 700, fill: C.sun } ),
		lanes( x, y, w, h, count, steps, { id: `${ id }-grid`, idle, gap } ),
	] );

}

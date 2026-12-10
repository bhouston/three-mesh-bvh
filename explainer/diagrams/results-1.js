// The result: a step for each group of ideas, from 1× to 2×, the two kinds of query, and the five terms of
// the cost of a ray, each of which got smaller.

import { C, SAFE, circle, group, line, rect } from '../shared/draw.js';
import { formula, text } from './_end.js';

// The throughput after each step, relative to each other: see docs/facts.md.
const STEPS = [
	[ 39, [ 'Before' ]],
	[ 44, [ 'Four-wide', 'quantized nodes' ]],
	[ 57, [ 'Leaves', 'of four' ]],
	[ 57, [ 'Inline', 'triangles' ]],
	[ 65, [ 'Leaves by', 'the heuristic' ]],
	[ 70, [ 'Closest point', 'in object space' ]],
	[ 75, [ 'Deferred', 'closest point' ]],
];

export default function ( d ) {

	const { tl } = d, base = 668, full = 424, pitch = SAFE.w / STEPS.length, barW = 206;
	const barX = ( i ) => SAFE.x + i * pitch + ( pitch - barW ) / 2, tall = ( value ) => value / ( STEPS[ 0 ][ 0 ] * 2 ) * full;

	d.add( line( SAFE.x, base - tall( STEPS[ 0 ][ 0 ] ), SAFE.right, base - tall( STEPS[ 0 ][ 0 ] ), { id: 'level', stroke: C.faint, sw: 2.5, dash: '4 10' } ) );

	d.add( group( 'stairs', STEPS.map( ( [ value, name ], i ) => {

		const before = i === 0 ? value : STEPS[ i - 1 ][ 0 ], x = barX( i );

		return group( null, [
			rect( x, base - tall( before ), barW, tall( before ), { fill: '#232a33', stroke: C.faint, sw: 2.5, rx: 6 } ),
			value > before ? rect( x, base - tall( value ), barW, tall( value ) - tall( before ), { fill: C.sun, 'fill-opacity': 0.85, stroke: C.sun, sw: 2.5, rx: 6 } ) : line( x, base - tall( value ), x + barW, base - tall( value ), { stroke: C.sun, sw: 5 } ),
			name.map( ( part, j ) => text( x + barW / 2, base + 38 + j * 30, part, { size: 25, weight: i === 0 ? 400 : 700, anchor: 'middle', fill: i === 0 ? C.dim : C.ink } ) ),
		], { cls: 'step' } );

	} ) ) );
	d.add( line( SAFE.x, base, SAFE.right, base, { stroke: C.dim, sw: 3 } ) );

	d.add( text( barX( 0 ) + barW / 2, base - tall( STEPS[ 0 ][ 0 ] ) - 18, '1×', { id: 'one', size: 44, weight: 900, anchor: 'middle', fill: C.dim } ) );
	d.add( text( barX( 6 ) + barW / 2, base - tall( STEPS[ 6 ][ 0 ] ) - 22, '2×', { id: 'two', size: 84, weight: 900, anchor: 'middle', fill: C.sun } ) );

	// the two kinds of query

	const badge = ( id, x, big, small, fill ) => group( id, [
		circle( x, 278, 94, { fill, 'fill-opacity': 0.14, stroke: fill, sw: 4 } ),
		text( x, 290, big, { size: 56, weight: 900, anchor: 'middle', fill } ),
		text( x, 328, small, { size: 24, weight: 700, anchor: 'middle' } ),
		text( x, 228, id === 'rays' ? 'more than' : '', { size: 22, anchor: 'middle', fill: C.dim } ),
	] );

	d.add( badge( 'rays', SAFE.x + 110, '2×', 'rays', C.bounce ) );
	d.add( badge( 'closest', SAFE.x + 340, '+70%', 'closest point', C.good ) );

	// the terms of the cost of a ray

	const terms = [[ 'N', 'nodes', 'fewer nodes' ], [ 'C', 'node', 'cheaper nodes' ], [ 'N', 'tris', 'fewer triangles' ], [ 'C', 'tri', 'cheaper triangles' ], [ 'C', 'bookkeeping', 'less bookkeeping' ]];
	const termW = ( SAFE.w - 4 * 24 ) / 5;

	d.add( group( 'terms', terms.map( ( [ letter, sub, words ], i ) => {

		const x = SAFE.x + i * ( termW + 24 );

		return group( `term-${ i }`, [
			rect( x, 774, termW, 104, { fill: C.sun, 'fill-opacity': 0.12, stroke: C.sun, sw: 3, rx: 14 } ),
			formula( x + termW / 2, 822, [ { t: letter, sub, italic: true }, { t: '  ↓', fill: C.good, weight: 900 } ], { size: 38, anchor: 'middle', fill: C.sun, weight: 700 } ),
			text( x + termW / 2, 860, words, { size: 26, weight: 700, anchor: 'middle' } ),
		] );

	} ) ) );

	tl.show( '#level, #one', 0.2 );
	tl.show( '#stairs .step', 0.2, { stagger: 0.12, y: 30 } );
	tl.show( '#two', Math.max( 1.2, d.cue( 'double the performance', 0.2 ) ), { scale: 0.5 } );
	tl.show( '#rays', d.cue( 'Ray queries' ), { scale: 0.6 } );
	tl.show( '#closest', d.cue( 'closest-point queries' ), { scale: 0.6 } );
	tl.show( '#terms', d.cue( 'one term', - 0.3 ) );
	terms.forEach( ( term, i ) => {

		tl.set( `#term-${ i }`, { opacity: 0.25 }, 0 );
		tl.to( `#term-${ i }`, { opacity: 1, duration: 0.3 }, d.cue( [ 'fewer nodes', 'cheaper nodes', 'fewer triangles', 'cheaper triangles', 'less bookkeeping' ][ i ] ) );

	} );

}

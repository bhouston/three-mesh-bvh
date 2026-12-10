// The ray and triangle test. Before: a return for each way to miss. After: everything is computed and one
// condition rejects, and the source is pasted into the leaf loops instead of being called.

import { C, SAFE, code, group, line, panel, rect } from '../shared/draw.js';
import { text } from './_leaves.js';

export default function ( d ) {

	const { tl } = d;
	const PY = 238, LW = 812, RX = SAFE.x + LW + 40, RW = SAFE.right - RX;

	// before, as it was on master

	const before = code( SAFE.x, PY, [
		'let det = - dot( ray.direction, n );',
		'if ( abs( det ) < DET_EPSILON ) { return result; }',
		'let invdet = 1.0 / det;',
		'let AO = ray.origin - a;',
		'let DAO = cross( AO, ray.direction );',
		'let u = dot( edge2, DAO ) * invdet;',
		'if ( u < 0.0 || u > 1.0 ) { return result; }',
		'let v = - dot( edge1, DAO ) * invdet;',
		'if ( v < 0.0 || u + v > 1.0 ) { return result; }',
		'let t = dot( AO, n ) * invdet;',
		'if ( t < threshold ) { return result; }',
	], { id: 'before', size: 23, w: LW, title: 'before' } );

	const branches = [ 1, 6, 8, 10 ];

	d.add( group( 'old', [
		before.svg,
		group( 'returns', branches.map( ( i ) => rect( SAFE.x + 10, before.lineY( i ) - 2, LW - 20, before.lineH, { cls: 'ret', fill: C.warn, 'fill-opacity': 0.18, stroke: C.warn, sw: 2, rx: 6 } ) ) ),
	] ) );

	d.add( text( SAFE.x, 212, `${ branches.length } branches`, { id: 'old-head', size: 40, weight: 900, fill: C.warn } ) );

	// after

	const after = code( RX, PY, [
		'let n = cross( edge1, edge2 );',
		'let det = - dot( direction, n );',
		'let invdet = 1.0 / det;',
		'let AO = origin - a;',
		'let DAO = cross( AO, direction );',
		'let u = dot( edge2, DAO ) * invdet;',
		'let v = - dot( edge1, DAO ) * invdet;',
		'let t = dot( AO, n ) * invdet;',
		'if ( abs( det ) >= 1e-15 && u >= 0.0 && v >= 0.0',
		'    && u + v <= 1.0 && t >= 0.0 && t < closest ) { … }',
	], { id: 'after', size: 23, w: RW, title: 'after' } );

	d.add( after.svg );
	d.add( rect( RX + 10, after.lineY( 8 ) - 2, RW - 20, after.lineH * 2, { id: 'one', fill: C.good, 'fill-opacity': 0.16, stroke: C.good, sw: 2, rx: 6 } ) );
	d.add( text( RX, 212, '1 condition', { id: 'new-head', size: 40, weight: 900, fill: C.good } ) );
	d.add( text( RX + RW - 28, PY + 44, 'Möller & Trumbore, 1997', { id: 'credit', size: 24, fill: C.dim, anchor: 'end' } ) );
	d.add( rect( RX - 5, PY - 5, RW + 10, after.h + 10, { id: 'snippet', stroke: C.sun, sw: 4, rx: 18 } ) );

	// the leaf loops that the source is pasted into

	const LY = 736, PW = 500, PX = [ SAFE.right - PW * 2 - 36, SAFE.right - PW ];

	[ 'first hit', 'any hit' ].forEach( ( name, i ) => d.add( group( `loop${ i }`, [
		panel( PX[ i ], LY, PW, 150 ),
		text( PX[ i ] + 24, LY + 40, 'for each triangle of the leaf {', { size: 22, mono: true, fill: C.dim } ),
		text( PX[ i ] + 24, LY + 132, '}', { size: 22, mono: true, fill: C.dim } ),
		text( PX[ i ] + PW - 24, LY + 132, name, { size: 24, weight: 700, anchor: 'end' } ),
		group( `paste${ i }`, [
			rect( PX[ i ] + 56, LY + 56, PW - 112, 46, { fill: C.sun, 'fill-opacity': 0.2, stroke: C.sun, sw: 2.5, rx: 8 } ),
			text( PX[ i ] + PW / 2, LY + 88, 'the test, pasted in', { size: 24, weight: 700, fill: C.sun, anchor: 'middle' } ),
		] ),
	] ) ) );

	d.add( group( 'call', [
		text( SAFE.x, LY + 62, 'intersectRayTriangle( … )', { size: 28, mono: true, fill: C.warn } ),
		line( SAFE.x - 6, LY + 53, SAFE.x + 25 * 28 * 0.6 + 6, LY + 53, { stroke: C.warn, sw: 2.5 } ),
		text( SAFE.x, LY + 112, 'no call per triangle', { size: 28, fill: C.dim } ),
	] ) );

	// the story

	tl.show( '#before', d.cue( 'It used to check' ), { y: 16 } );
	tl.show( '#returns .ret', d.cue( 'each way a triangle', 0.2 ), { stagger: 0.35 } );
	tl.show( '#old-head', d.cue( 'its own branch' ), { x: - 20 } );

	tl.show( '#after', d.cue( "Now it's a form" ), { y: 16 } );
	tl.show( '#credit', d.cue( 'Möller' ) );
	tl.highlight( after, 0, d.cue( 'computes everything' ), 8 );
	tl.highlight( after, null, d.cue( 'one combined condition', - 0.1 ) );
	tl.show( '#one', d.cue( 'one combined condition' ) );
	tl.show( '#new-head', d.cue( 'one combined condition', 0.2 ), { x: - 20 } );

	tl.pulse( '#returns .ret', d.cue( 'a branch per case' ), { amount: 1.02 } );

	tl.to( '#old, #old-head', { opacity: 0.45, duration: 0.4 }, d.cue( 'That test is written once' ) );
	tl.show( '#snippet', d.cue( 'written once' ) );
	tl.show( '#loop0, #loop1', d.cue( 'pasted straight', - 0.3 ), { stagger: 0.15, y: 16 } );
	tl.show( '#paste0, #paste1', d.cue( 'pasted straight', 0.1 ), { stagger: 0.3, y: - 120, duration: 0.6 } );
	tl.show( '#call', d.cue( 'no function call' ), { x: - 20 } );

}

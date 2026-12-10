// The ray and triangle test. Before: a return for each way to miss. After: everything is computed and one
// condition rejects. In a warp a thread that leaves early only waits for the others.

import { C, SAFE, code, group, rect } from '../shared/draw.js';
import { warp } from './_gpu.js';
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

	// what an early exit buys in a warp: the thread that leaves waits for the others. With one test nobody waits.

	const EXIT = [ 4, 1, 4, 2, 1, 4, 3, 1, 4, 2, 4, 1, 3, 4, 1, 2 ]; // the branch at which a thread leaves; 4 is a hit
	const GY = 778, GW = 470, GH = 100;

	d.add( group( 'early', [
		warp( SAFE.x + 10, GY, GW, GH, { id: 'exits', idle: ( lane, step ) => step >= EXIT[ lane ] } ),
		text( SAFE.x + GW + 50, GY + 44, 'leave early,', { size: 30, weight: 700, fill: C.warn } ),
		text( SAFE.x + GW + 50, GY + 84, 'wait anyway', { size: 30, weight: 700, fill: C.warn } ),
	] ) );

	d.add( group( 'together', [
		warp( RX + 10, GY, GW, GH, { id: 'all' } ),
		text( RX + GW + 50, GY + 44, 'one test,', { size: 30, weight: 700, fill: C.good } ),
		text( RX + GW + 50, GY + 84, 'nobody waits', { size: 30, weight: 700, fill: C.good } ),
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

	tl.pulse( '#returns .ret', d.cue( 'leaves early' ), { amount: 1.02 } );
	tl.show( '#early', d.cue( 'A thread that leaves early', - 0.1 ), { y: 16 } );
	tl.show( '#exits-grid .step', d.cue( 'A thread that leaves early', 0.1 ), { stagger: 0.3, duration: 0.25 } );
	tl.pulse( '#exits-grid .idle', d.cue( 'It just waits', 0.2 ), { amount: 1.2 } );
	tl.show( '#together', d.cue( 'so the early exits', - 0.2 ), { y: 16 } );
	tl.show( '#all-grid .step', d.cue( 'so the early exits' ), { stagger: 0.15, duration: 0.2 } );

}

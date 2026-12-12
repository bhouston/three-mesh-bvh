// The end card: thanks, the library, and the work this drew on.

import { C, SAFE, group, rect } from '../shared/draw.js';
import { text } from './_end.js';

const SOURCES = [
	[ 'Wald, Benthin, Boulos', '2008', 'four-wide trees' ],
	[ 'Ylitie, Karras, Laine', '2017', 'compressed wide nodes' ],
	[ 'Möller, Trumbore', '1997', 'the triangle test' ],
	[ 'Embree', '', 'closest point in object space' ],
	[ 'tinybvh', '', 'deferred results' ],
];

export default function ( d ) {

	const { tl } = d, listX = 1010, rowH = 108, top = 270;

	d.add( group( 'thanks', [
		rect( SAFE.x, 330, 10, 300, { fill: C.sun, rx: 5 } ),
		text( SAFE.x + 48, 420, 'Thanks for', { size: 104, weight: 900 } ),
		text( SAFE.x + 48, 530, 'watching', { size: 104, weight: 900 } ),
		text( SAFE.x + 52, 616, 'three-mesh-bvh', { size: 48, weight: 700, fill: C.sun, mono: true } ),
	] ) );
	d.add( text( SAFE.x + 52, 690, 'ray and closest-point queries on WebGPU, twice as fast', { id: 'what', size: 28, fill: C.dim } ) );

	d.add( group( 'sources', [
		text( listX, 232, 'Built on', { id: 'built', size: 30, weight: 700, fill: C.dim } ),
		SOURCES.map( ( [ who, year, what ], i ) => group( null, [
			rect( listX, top + i * rowH, SAFE.right - listX, rowH - 16, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			text( listX + 28, top + i * rowH + 42, who, { size: 34, weight: 700, mono: year === '' } ),
			text( SAFE.right - 28, top + i * rowH + 42, year, { size: 30, fill: C.sun, anchor: 'end', mono: true, weight: 700 } ),
			text( listX + 28, top + i * rowH + 76, what, { size: 24, fill: C.dim } ),
		], { cls: 'row' } ) ),
		text( listX, top + SOURCES.length * rowH + 30, 'links in the description', { id: 'links', size: 26, fill: C.dim } ),
	] ) );

	tl.show( '#built', 0.2 );
	tl.show( '#sources .row', 0.3, { stagger: 0.12, x: 24, duration: 0.3 } );
	tl.show( '#links', d.cue( 'in the description', - 0.2 ) );
	tl.show( '#thanks', 0.2, { x: - 24 } );
	tl.show( '#what', 0.6 );
	tl.pulse( '#thanks', d.cue( 'Thanks for watching' ), { amount: 1.04 } );

}

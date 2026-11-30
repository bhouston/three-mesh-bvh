import { StructTypeNode } from 'three/webgpu';
import { wgslTagFn } from '../nodes/WGSLTagFnNode.js';
import { bvhNodeStruct } from '../tsl/structs.js';

// A ray with what the traversal needs of it derived once per ray and object rather than per node.
// "invDirection" is clamped to a large finite value, so an axis the ray is parallel to takes no branch:
// its slab is entered and left at an infinity of the same sign if the origin is outside of it.
// "maxDist" is the largest float for an unbounded ray and "distScale" converts a distance along the
// ray to world space. "octant" has a bit set per axis the ray travels down, x in bit 2.
export const traversalRayStruct = new StructTypeNode( {
	origin: 'vec3f',
	direction: 'vec3f',
	maxDist: 'float',
	invDirection: 'vec3f',
	distScale: 'float',
	octant: 'uint',
}, 'BVHTraversalRay' );

export const toTraversalRay = wgslTagFn/* wgsl */`
	fn bvh_toTraversalRay( origin: vec3f, direction: vec3f, maxDist: f32, distScale: f32 ) -> ${ traversalRayStruct } {

		const MAX_INV = 1e18;
		let parallel = direction == vec3f( 0.0 );

		var ray: ${ traversalRayStruct };
		ray.origin = origin;
		ray.direction = direction;
		ray.maxDist = maxDist;
		ray.invDirection = clamp( select( 1.0 / select( direction, vec3f( 1.0 ), parallel ), vec3f( MAX_INV ), parallel ), vec3f( - MAX_INV ), vec3f( MAX_INV ) );
		ray.distScale = distScale;
		ray.octant = dot( vec3u( direction < vec3f( 0.0 ) ), vec3u( 4u, 2u, 1u ) );
		return ray;

	}
`;

// The 8 bit bounds of four children on one axis as floats in [ 1, 2 ): the bits go straight into
// the mantissa, which costs no conversion from an integer.
const unpackBounds = wgslTagFn/* wgsl */`
	fn bvh_unpackBounds( w: u32 ) -> vec4f {

		return bitcast<vec4f>( ( vec4u( w << 15u, w << 7u, w >> 1u, w >> 9u ) & vec4u( 0x007f8000u ) ) | vec4u( 0x3f800000u ) );

	}
`;

// The hit mask of four of the eight children of a node from their meta data and whether each is
// intersected: a bit per child node in the top byte, in the order a shape with the octant of
// "octinv4" reaches them, and a bit per primitive of the leaves below.
export const nodeHitMask = wgslTagFn/* wgsl */`
	fn bvh_nodeHitMask( meta4: u32, octinv4: u32, isHit: vec4<bool> ) -> u32 {

		const SHIFTS = vec4u( 0u, 8u, 16u, 24u );
		let isInner4 = ( meta4 & ( meta4 << 1u ) ) & 0x10101010u;
		let innerMask4 = ( isInner4 << 4u ) - ( isInner4 >> 4u );
		let bitIndex4 = ( meta4 ^ ( octinv4 & innerMask4 ) ) & 0x1f1f1f1fu;
		let childBits4 = ( meta4 >> 5u ) & 0x07070707u;
		let bits = ( ( vec4u( childBits4 ) >> SHIFTS ) & vec4u( 255u ) ) << ( ( vec4u( bitIndex4 ) >> SHIFTS ) & vec4u( 31u ) );
		let hits = select( vec4u( 0u ), bits, isHit );
		return hits.x | hits.y | hits.z | hits.w;

	}
`;

// The hit mask of four of the eight children of a node for a ray: "lo" and "hi" hold their bounds on
// each axis, "idir" and "orig" give the distance to a quantized plane and "tmax" is where the ray ends.
const rayHalfHits = wgslTagFn/* wgsl */`
	fn bvh_rayHalfHits( meta4: u32, octinv4: u32, lo: vec3u, hi: vec3u, neg: vec3<bool>, idir: vec3f, orig: vec3f, tmax: f32 ) -> u32 {

		// the ray enters through the side facing it
		let near = select( lo, hi, neg );
		let far = select( hi, lo, neg );
		let tminx = ${ unpackBounds }( near.x ) * idir.x + orig.x;
		let tmaxx = ${ unpackBounds }( far.x ) * idir.x + orig.x;
		let tminy = ${ unpackBounds }( near.y ) * idir.y + orig.y;
		let tmaxy = ${ unpackBounds }( far.y ) * idir.y + orig.y;
		let tminz = ${ unpackBounds }( near.z ) * idir.z + orig.z;
		let tmaxz = ${ unpackBounds }( far.z ) * idir.z + orig.z;
		let cmin = max( max( max( tminx, tminy ), tminz ), vec4f( 0.0 ) );
		let cmax = min( min( min( tmaxx, tmaxy ), tmaxz ), vec4f( tmax ) );
		return ${ nodeHitMask }( meta4, octinv4, cmin <= cmax );

	}
`;

// Returns the hit mask of a node for a ray: the children whose bounds it enters nearer than "limit",
// a distance in world space. This is the node test of "traverse_cwbvh" of tinybvh: the ray is tested
// against the quantized bounds without unpacking them, four children at a time.
export const rayNodeHits = wgslTagFn/* wgsl */`
	fn bvh_rayNodeHits( ray: ${ traversalRayStruct }, node: ${ bvhNodeStruct }, octinv4: u32, limit: f32 ) -> u32 {

		// the distance to a quantized plane "q" on an axis is "( 1 + q / 256 ) * idir + orig"
		let exponents = ( vec3u( node.exponents ) >> vec3u( 0u, 8u, 16u ) ) & vec3u( 0xffu );
		let idir = bitcast<vec3f>( exponents << vec3u( 23u ) ) * ray.invDirection * 256.0;
		let orig = ( node.origin - ray.origin ) * ray.invDirection - idir;
		let tmax = limit / ray.distScale;
		let neg = ray.invDirection < vec3f( 0.0 );
		return
			${ rayHalfHits }( node.childMeta[ 0 ], octinv4, vec3u( node.lo[ 0 ], node.lo[ 2 ], node.lo[ 4 ] ), vec3u( node.hi[ 0 ], node.hi[ 2 ], node.hi[ 4 ] ), neg, idir, orig, tmax ) |
			${ rayHalfHits }( node.childMeta[ 1 ], octinv4, vec3u( node.lo[ 1 ], node.lo[ 3 ], node.lo[ 5 ] ), vec3u( node.hi[ 1 ], node.hi[ 3 ], node.hi[ 5 ] ), neg, idir, orig, tmax );

	}
`;

// Returns the distance along the ray to a triangle in x, the barycoords of its second and third
// vertex in yz and the determinant in w, which is positive for a front face and 0 where the ray
// misses the triangle or is parallel to it. A hit behind the ray origin has a negative distance.
// The triangle is its first vertex and the edges from it to the second and third, as "fns.getTriangle"
// returns them.
export const rayTriangleDistance = wgslTagFn/* wgsl */`
	fn bvh_rayTriangleDistance( origin: vec3f, direction: vec3f, edge1: vec3f, edge2: vec3f, a: vec3f ) -> vec4f {

		const DET_EPSILON = 1e-15;

		// one test rejects every miss, as a branch per case costs more than the work it skips
		let n = cross( edge1, edge2 );
		let det = - dot( direction, n );
		let invdet = 1.0 / det;
		let AO = origin - a;
		let DAO = cross( AO, direction );
		let u = dot( edge2, DAO ) * invdet;
		let v = - dot( edge1, DAO ) * invdet;
		if ( ! ( abs( det ) >= DET_EPSILON && u >= 0.0 && v >= 0.0 && u + v <= 1.0 ) ) {

			return vec4f( 0.0 );

		}

		return vec4f( dot( AO, n ) * invdet, u, v, det );

	}
`;

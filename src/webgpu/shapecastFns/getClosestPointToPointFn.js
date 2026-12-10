/** @import { BVHComputeData } from '../BVHComputeData.js' */
import { float, mat4, uint, vec3 } from 'three/tsl';
import { wgslTagCode, wgslTagFn } from '../nodes/WGSLTagFnNode.js';
import { bvhNodeStruct, pointQueryResultStruct } from '../tsl/structs.js';
import { closestPointToTriangle } from '../tsl/fns.js';

/**
 * Builds the `closestPointToPoint` shapecast function: finds the closest point on any triangle in
 * the BVH to the given query point.
 *
 * @private
 * @param {BVHComputeData} bvhData
 * @returns {Function} TSL function node for the TLAS traversal.
 */
export function getClosestPointToPointFn( bvhData ) {

	// these are proxy nodes, so they can be referenced before the storage buffers exist
	const { objects } = bvhData.storage;
	const { getTriangleIndices, getVertexPosition } = bvhData.fns;

	// The matrix of the object being traversed and the point in world space, for the triangles. The
	// nodes of an object are tested in its local space, where the squared distance of a point to a box
	// in world space is at least its squared gaps to the box per axis weighted by "metric".
	const scratchToWorldMat = mat4().toVar( 'bvh_toWorldMat' );
	const worldPoint = vec3().toVar( 'bvh_cppPoint' );
	const metric = vec3().toVar( 'bvh_cppMetric' );

	// The squared distance to the closest point so far, its triangle and its object. A closer triangle
	// writes these alone and the result is derived from them once the traversal is complete.
	const closest = float().toVar( 'bvh_cppDistanceSq' );
	const closestTriangle = uint().toVar( 'bvh_cppTriangle' );
	const closestObject = uint().toVar( 'bvh_cppObject' );

	// declares the vertices "a", "b" and "c" of triangle "ti" in world space and the barycoord of the
	// point of it closest to "point"
	const closestPointSnippet = wgslTagCode/* wgsl */`
		${ bvhData.inlineTriangles ? wgslTagCode/* wgsl */`
		let base = indexOffset + ti * 3u;
		let edge1 = bitcast<vec3f>( ${ bvhData.storage.triangles }[ base ].xyz );
		let edge2 = bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 1u ].xyz );
		let a = ( toWorld * vec4f( bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 2u ].xyz ), 1.0 ) ).xyz;
		let b = a + ( toWorld * vec4f( edge1, 0.0 ) ).xyz;
		let c = a + ( toWorld * vec4f( edge2, 0.0 ) ).xyz;
		` : wgslTagCode/* wgsl */`
		let indices = ${ getTriangleIndices }( ti, indexOffset );
		let a = ( toWorld * vec4f( ${ getVertexPosition }( indices.x, attributesOffset ), 1.0 ) ).xyz;
		let b = ( toWorld * vec4f( ${ getVertexPosition }( indices.y, attributesOffset ), 1.0 ) ).xyz;
		let c = ( toWorld * vec4f( ${ getVertexPosition }( indices.z, attributesOffset ), 1.0 ) ).xyz;
		` }
		let barycoord = ${ closestPointToTriangle }( point, a, b, c );
	`;

	// The squared distance from a point to a triangle, as "closestPointToTriangle" finds it, from the
	// offset "p0" of the point from the first vertex and the edges to the second and third.
	const triangleDistanceSq = wgslTagFn/* wgsl */`
		fn bvh_cppTriangleDistanceSq( p0: vec3f, e1: vec3f, e2: vec3f ) -> f32 {

			let nor = cross( e2, e1 );
			let q = cross( nor, p0 );
			let d = 1.0 / dot( nor, nor );
			var u = - d * dot( q, e2 );
			var v = d * dot( q, e1 );
			if ( u < 0.0 ) {

				v = 1.0 - clamp( dot( e2 - p0, e2 ) / dot( e2, e2 ), 0.0, 1.0 );
				u = 0.0;

			} else if ( v < 0.0 ) {

				u = clamp( dot( p0, e1 ) / dot( e1, e1 ), 0.0, 1.0 );
				v = 0.0;

			} else if ( 1.0 - u - v < 0.0 ) {

				let e21 = e2 - e1;
				v = clamp( dot( p0 - e1, e21 ) / dot( e21, e21 ), 0.0, 1.0 );
				u = 1.0 - v;

			}

			let delta = p0 - u * e1 - v * e2;
			return dot( delta, delta );

		}
	`;

	// declares the squared distance "distSq" from "point" to triangle "ti"
	const distanceSnippet = bvhData.inlineTriangles ? wgslTagCode/* wgsl */`
		let base = indexOffset + ti * 3u;
		let e1 = ( toWorld * vec4f( bitcast<vec3f>( ${ bvhData.storage.triangles }[ base ].xyz ), 0.0 ) ).xyz;
		let e2 = ( toWorld * vec4f( bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 1u ].xyz ), 0.0 ) ).xyz;
		let a = ( toWorld * vec4f( bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 2u ].xyz ), 1.0 ) ).xyz;
		// the plane of the triangle is no farther than the triangle
		let p0 = point - a;
		let nor = cross( e1, e2 );
		let height = dot( nor, p0 );
		var distSq = 3.402823e38;
		if ( height * height < ${ closest } * dot( nor, nor ) ) {

			distSq = ${ triangleDistanceSq }( p0, e1, e2 );

		}
	` : wgslTagCode/* wgsl */`
		${ closestPointSnippet }
		let delta = point - ( barycoord.x * a + barycoord.y * b + barycoord.z * c );
		let distSq = dot( delta, delta );
	`;

	const traversal = bvhData.getShapecastFn( {
		name: 'bvh_ClosestPointToPointTraversal',
		shapeStruct: 'vec3f',
		resultStruct: pointQueryResultStruct,

		distanceLimit: closest,
		nodeDistanceFn: wgslTagFn/* wgsl */`
			fn cppNodeDistance( point: vec3f, node: ${ bvhNodeStruct }, result: ptr<function, ${ pointQueryResultStruct }> ) -> vec4f {

				const SHIFTS = vec4u( 0u, 8u, 16u, 24u );
				let exponents = ( vec3u( node.exponents ) >> vec3u( 0u, 8u, 16u ) ) & vec3u( 0xffu );
				let scale = bitcast<vec3f>( exponents << vec3u( 23u ) );

				// the gap between the point and the four children on each axis
				let minX = vec4f( ( vec4u( node.bounds[ 0 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let minY = vec4f( ( vec4u( node.bounds[ 1 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let minZ = vec4f( ( vec4u( node.bounds[ 2 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let maxX = vec4f( ( vec4u( node.bounds[ 3 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let maxY = vec4f( ( vec4u( node.bounds[ 4 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let maxZ = vec4f( ( vec4u( node.bounds[ 5 ] ) >> SHIFTS ) & vec4u( 0xffu ) );
				let p = point - node.origin;
				let dx = max( max( minX * scale.x - p.x, p.x - maxX * scale.x ), vec4f( 0.0 ) );
				let dy = max( max( minY * scale.y - p.y, p.y - maxY * scale.y ), vec4f( 0.0 ) );
				let dz = max( max( minZ * scale.z - p.z, p.z - maxZ * scale.z ), vec4f( 0.0 ) );

				let m = ${ metric };
				let distanceSq = m.x * dx * dx + m.y * dy * dy + m.z * dz * dz;

				// skip the unused children and the bounds farther than the closest point so far
				return select( distanceSq, vec4f( - 1.0 ), ( minX > maxX ) | ( distanceSq >= vec4f( ${ closest } ) ) );

			}
		`,

		intersectRangeFn: wgslTagFn /* wgsl */`
			fn cppIntersectsRange( shape: vec3f, offset: u32, count: u32, indexOffset: u32, attributesOffset: u32, result: ptr<function, ${ pointQueryResultStruct }> ) -> bool {

				var didHit = false;
				let toWorld = ${ scratchToWorldMat };

				let point = ${ worldPoint };
				for ( var ti = offset; ti < offset + count; ti ++ ) {

					${ distanceSnippet }
					if ( distSq < ${ closest } ) {

						${ closest } = distSq;
						${ closestTriangle } = ti;
						didHit = true;

					}

				}

				return didHit;

			}
		`,

		resetShapeFn: wgslTagFn/* wgsl */`
			fn cppResetShape( objectIndex: u32 ) -> void {

				// the top-level bounds are in world space
				${ metric } = vec3f( 1.0 );

			}
		`,

		transformShapeFn: wgslTagFn/* wgsl */`
			fn cppTransformShape( shape: ptr<function, vec3f>, objectIndex: u32 ) -> bool {

				let toWorld = ${ objects }[ objectIndex ].matrixWorld;
				let toLocal = ${ objects }[ objectIndex ].inverseMatrixWorld;
				${ scratchToWorldMat } = toWorld;
				*shape = ( toLocal * vec4f( *shape, 1.0 ) ).xyz;

				// The squared length of a local offset in world space is at least its squared components
				// weighted by the diagonal of the Gram matrix less the other terms of each row, which is
				// exact without a shear, and at least its squared length times "isotropic", a lower bound of
				// the smallest eigenvalue of the Gram matrix, which takes over under a strong shear.
				let x = toWorld[ 0 ].xyz;
				let y = toWorld[ 1 ].xyz;
				let z = toWorld[ 2 ].xyz;
				let lengthSq = vec3f( dot( x, x ), dot( y, y ), dot( z, z ) );
				let skew = abs( vec3f( dot( x, y ), dot( x, z ), dot( y, z ) ) );
				let diagonal = lengthSq - vec3f( skew.x + skew.y, skew.x + skew.z, skew.y + skew.z );
				let det = dot( x, cross( y, z ) );
				let trace = lengthSq.x + lengthSq.y + lengthSq.z;
				let isotropic = 4.0 * det * det / ( trace * trace );
				${ metric } = select( vec3f( isotropic ), diagonal, all( diagonal >= vec3f( isotropic ) ) );
				return true;

			}
		`,

		transformResultFn: wgslTagFn/* wgsl */`
			fn cppTransformResult( result: ptr<function, ${ pointQueryResultStruct }>, objectIndex: u32 ) -> void {

				${ closestObject } = objectIndex;

			}
		`,
	} );

	const fn = wgslTagFn/* wgsl */`
		fn bvh_ClosestPointToPoint( point: vec3f, result: ptr<function, ${ pointQueryResultStruct }> ) -> bool {

			${ worldPoint } = point;
			${ metric } = vec3f( 1.0 );
			${ closest } = select( 3.402823e38, result.distanceSq, result.found );
			if ( ! ${ traversal }( point, result ) ) {

				return false;

			}

			// derive the result from the closest triangle, once the traversal is complete
			let objectIndex = ${ closestObject };
			let toWorld = ${ objects }[ objectIndex ].matrixWorld;
			let indexOffset = ${ objects }[ objectIndex ].indexOffset;
			let attributesOffset = ${ objects }[ objectIndex ].attributesOffset;
			let ti = ${ closestTriangle };
			${ closestPointSnippet }
			let closestPoint = barycoord.x * a + barycoord.y * b + barycoord.z * c;
			let delta = point - closestPoint;
			let normal = normalize( cross( a - b, b - c ) );
			result.closestPoint = closestPoint;
			result.barycoord = barycoord;
			result.distanceSq = dot( delta, delta );
			result.faceNormal = normal;
			result.side = sign( dot( normal, delta ) );
			result.faceIndices = vec4u( ${ getTriangleIndices }( ti, indexOffset ), ti );
			result.objectIndex = objectIndex;
			result.found = true;
			return true;

		}
	`;

	fn.outputType = pointQueryResultStruct;
	fn.functionName = 'bvh_ClosestPointToPoint';
	return fn;

}

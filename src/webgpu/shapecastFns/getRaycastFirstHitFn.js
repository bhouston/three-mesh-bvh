/** @import { BVHComputeData } from '../BVHComputeData.js' */
import { wgslTagFn } from '../nodes/WGSLTagFnNode.js';
import { rayStruct, rayIntersectionResultStruct, bvhNodeStruct } from '../tsl/structs.js';
import { rayNodeHits, rayTriangleDistance, toTraversalRay, traversalRayStruct } from './rayShapecastUtils.js';

/**
 * Builds the `raycastFirstHit` shapecast function: traverses the BVH front to back and returns the
 * closest ray / triangle intersection.
 *
 * @private
 * @param {BVHComputeData} bvhData
 * @returns {Function} TSL function node for the TLAS traversal.
 */
export function getRaycastFirstHitFn( bvhData ) {

	// these are proxy nodes, so they can be referenced before the storage buffers exist
	const { objects } = bvhData.storage;
	const { getTriangle, getTriangleIndices } = bvhData.fns;

	const traversal = bvhData.getShapecastFn( {
		name: 'bvh_RaycastFirstHitTraversal',
		shapeStruct: traversalRayStruct,
		resultStruct: rayIntersectionResultStruct,

		nodeHitsFn: wgslTagFn/* wgsl */`
			fn rayNodeHits( ray: ${ traversalRayStruct }, node: ${ bvhNodeStruct }, octinv4: u32, result: ptr<function, ${ rayIntersectionResultStruct }> ) -> u32 {

				// skip the bounds beyond the end of the ray or the closest hit so far
				var limit = ray.maxDist;
				if ( result.didHit ) {

					limit = min( limit, result.dist );

				}

				return ${ rayNodeHits }( ray, node, octinv4, limit );

			}
		`,
		octantFn: wgslTagFn/* wgsl */`
			fn rayOctant( ray: ${ traversalRayStruct } ) -> u32 {

				return ray.octant;

			}
		`,
		intersectRangeFn: wgslTagFn/* wgsl */`
			fn intersectRange( ray: ${ traversalRayStruct }, offset: u32, count: u32, indexOffset: u32, attributesOffset: u32, result: ptr<function, ${ rayIntersectionResultStruct }> ) -> bool {

				// the closest hit so far, so only the triangles that are nearer are recorded
				var limit = ray.maxDist;
				if ( result.didHit ) {

					limit = min( limit, result.dist );

				}

				var didHit = false;
				for ( var ti = offset; ti < offset + count; ti = ti + 1u ) {

					// the normal is left to "transformResult", which runs once per object that is hit
					let tri = ${ getTriangle }( ti, indexOffset, attributesOffset );
					let hit = ${ rayTriangleDistance }( ray.origin, ray.direction, tri[ 0 ], tri[ 1 ], tri[ 2 ] );
					let dist = hit.x * ray.distScale;
					if ( hit.w != 0.0 && hit.x >= 0.0 && dist < limit ) {

						limit = dist;
						result.didHit = true;
						result.dist = dist;
						result.side = sign( hit.w );
						result.barycoord = vec3f( 1.0 - hit.y - hit.z, hit.y, hit.z );
						result.indices = vec4u( ${ getTriangleIndices }( ti, indexOffset ), ti );

						didHit = true;

					}

				}

				return didHit;

			}
		`,
		// EXPERIMENT: one triangle with nothing called, for the inline triangle records only. The
		// vertex indices are left to "transformResult", which runs once per object that is hit.
		intersectPrimitiveFn: bvhData.inlineTriangles ? wgslTagFn/* wgsl */`
			fn intersectTriangle( ray: ${ traversalRayStruct }, ti: u32, indexOffset: u32, attributesOffset: u32, result: ptr<function, ${ rayIntersectionResultStruct }> ) -> bool {

				let base = indexOffset + ti * 3u;
				let edge1 = bitcast<vec3f>( ${ bvhData.storage.triangles }[ base ].xyz );
				let edge2 = bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 1u ].xyz );
				let a = bitcast<vec3f>( ${ bvhData.storage.triangles }[ base + 2u ].xyz );
				let n = cross( edge1, edge2 );
				let det = - dot( ray.direction, n );
				let invdet = 1.0 / det;
				let AO = ray.origin - a;
				let DAO = cross( AO, ray.direction );
				let u = dot( edge2, DAO ) * invdet;
				let v = - dot( edge1, DAO ) * invdet;
				if ( ! ( abs( det ) >= 1e-15 && u >= 0.0 && v >= 0.0 && u + v <= 1.0 ) ) {

					return false;

				}

				// only a hit nearer than the end of the ray and the closest hit so far is recorded
				let t = dot( AO, n ) * invdet;
				let dist = t * ray.distScale;
				let limit = select( ray.maxDist, min( ray.maxDist, result.dist ), result.didHit );
				if ( ! ( t >= 0.0 && dist < limit ) ) {

					return false;

				}

				result.didHit = true;
				result.dist = dist;
				result.side = sign( det );
				result.barycoord = vec3f( 1.0 - u - v, u, v );
				result.indices.w = ti;
				return true;

			}
		` : null,
		transformShapeFn: wgslTagFn/* wgsl */`
			fn transformRay( ray: ptr<function, ${ traversalRayStruct }>, objectIndex: u32 ) -> bool {

				let toLocal = ${ objects }[ objectIndex ].inverseMatrixWorld;
				let origin = ( toLocal * vec4f( ray.origin, 1.0 ) ).xyz;
				let direction = ( toLocal * vec4f( ray.direction, 0.0 ) ).xyz;
				let len = length( direction );
				*ray = ${ toTraversalRay }( origin, direction / len, ray.maxDist, 1.0 / len );
				return true;

			}
		`,
		transformResultFn: wgslTagFn/* wgsl */`
			fn transformResult( hit: ptr<function, ${ rayIntersectionResultStruct }>, objectIndex: u32 ) -> void {

				let object = ${ objects }[ objectIndex ];
				let tri = ${ getTriangle }( hit.indices.w, object.indexOffset, object.attributesOffset );
				let normal = hit.side * cross( tri[ 0 ], tri[ 1 ] );
				hit.normal = normalize( ( transpose( object.inverseMatrixWorld ) * vec4f( normal, 0.0 ) ).xyz );
				hit.indices = vec4u( ${ getTriangleIndices }( hit.indices.w, object.indexOffset ), hit.indices.w );
				hit.objectIndex = objectIndex;

			}
		`,
	} );

	const fn = wgslTagFn/* wgsl */`
		fn bvh_RaycastFirstHit( ray: ${ rayStruct }, result: ptr<function, ${ rayIntersectionResultStruct }> ) -> bool {

			let maxDist = select( 3.402823e38, ray.maxDist, ray.maxDist > 0.0 );
			return ${ traversal }( ${ toTraversalRay }( ray.origin, ray.direction, maxDist, 1.0 ), result );

		}
	`;

	fn.outputType = rayIntersectionResultStruct;
	fn.functionName = 'bvh_RaycastFirstHit';
	return fn;

}

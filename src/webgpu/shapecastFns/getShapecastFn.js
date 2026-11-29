/** @import { StructTypeNode } from 'three/webgpu' */
/** @import { BVHComputeData } from '../BVHComputeData.js' */
import { wgslTagCode, wgslTagFn } from '../nodes/WGSLTagFnNode.js';
import { bvhNodeStruct, bvhNodeBoundsStruct } from '../tsl/structs.js';
import { BVH_STACK_DEPTH } from '../tsl/constants.js';
import { NOT_INTERSECTED, STOP_TRAVERSAL } from '../../core/Constants.js';

/**
 * Builds a WGSL shapecast function that traverses the TLAS and per-cluster BLAS in a single
 * merged stack/loop for a custom shape type. The returned function signature is:
 * `fn name( shape: ShapeStruct[, result: ptr<function, ResultStruct>] ) -> bool`
 *
 * @private
 * @param {BVHComputeData} bvhData - The compute data whose storage buffers are referenced.
 * @param {Object} options
 * @param {string} [options.name] - Function name. Defaults to a random identifier.
 * @param {StructTypeNode} options.shapeStruct - TSL struct or definition describing the query shape.
 * @param {StructTypeNode|null} [options.resultStruct] - TSL struct for the accumulated result, or null.
 * @param {Function|null} [options.prefixFn] - function node that runs before the bvh traversal - useful for resetting or initializing necessary module variables.
 * @param {Function} [options.intersectsBoundsFn] - function node testing the shape against a BVH node's bounds.
 * @param {Function|null} [options.boundsDistanceFn] - function node returning the distance from the shape to a BVH node's bounds, or
 * a negative value if they are not intersected. Replaces `intersectsBoundsFn` and traverses the nearest bounds first.
 * @param {Function|null} [options.nodeDistanceFn] - function node returning the `boundsDistanceFn` distances to the bounds of the four
 * children of a `BVHNode` as a `vec4f`, negative for an unused child. Replaces `boundsDistanceFn` where the tests can be vectorized
 * or made against the quantized bounds.
 * @param {Function|null} [options.octantFn] - function node returning the octant the shape travels towards, with a bit set per
 * negative axis, which orders the children of a node nearest first.
 * @param {Function} options.intersectRangeFn - function node testing a leaf triangle range, called with the shape,
 * the range's triangle offset and count, the "indexOffset" and "attributesOffset" of the geometry being traversed
 * to pass to `fns.getTriangleIndices` and `fns.getVertexPosition`, and the result.
 * Returns `NOT_INTERSECTED` (0), `INTERSECTED` (1), or `STOP_TRAVERSAL` (3, a hit that ends the entire traversal
 * after running `transformResultFn` and `resetShapeFn`). Boolean returns remain supported: false misses and true hits without stopping.
 * @param {Function|null} [options.transformShapeFn] - function node that transforms the shape into object local space.
 * Returns whether to traverse the object. When returning false the shape and any per-object state must be left
 * untouched, since `resetShapeFn` is not called for a skipped object.
 * @param {Function|null} [options.transformResultFn] - function node that transforms a hit result back to world space.
 * @param {Function|null} [options.resetShapeFn] - function node called after each BLAS traversal to reset any per-object state set by `transformShapeFn`.
 * @returns {Function} TSL function node for the traversal.
 */
// the flag of a leaf child, which the kind of a child becomes in the top bits of its second word
const LEAF_FLAG = 0x80000000;

// returns the bounds of one child of a node
const childBox = wgslTagFn/* wgsl */`
	fn bvh_childBox( node: ${ bvhNodeStruct }, i: u32 ) -> ${ bvhNodeBoundsStruct } {

		// the quantization step of each axis is a power of two
		let exponents = ( vec3u( node.exponents ) >> vec3u( 0u, 8u, 16u ) ) & vec3u( 0xffu );
		let scale = bitcast<vec3f>( exponents << vec3u( 23u ) );
		let shift = 8u * ( i & 3u );

		var result: ${ bvhNodeBoundsStruct };
		for ( var c = 0u; c < 3u; c ++ ) {

			let quantizedMin = ( node.bounds[ 2u * c + ( i >> 2u ) ] >> shift ) & 0xffu;
			let quantizedMax = ( node.bounds[ 2u * c + 6u + ( i >> 2u ) ] >> shift ) & 0xffu;
			result.min[ c ] = node.origin[ c ] + f32( quantizedMin ) * scale[ c ];
			result.max[ c ] = node.origin[ c ] + f32( quantizedMax ) * scale[ c ];

		}

		return result;

	}
`;

// Returns a child of a node as its node index, first triangle or BLAS entry node in x. y is 0 for a
// node, or the leaf flags above the triangle count or object index.
const getChild = wgslTagFn/* wgsl */`
	fn bvh_getChild( node: ${ bvhNodeStruct }, i: u32 ) -> vec2u {

		let low = node.childLow[ i ];
		let high = ( node.childHigh[ i >> 1u ] >> ( 16u * ( i & 1u ) ) ) & 0xffffu;
		let kind = high >> 14u;
		let indexBits = select( 28u, 24u, kind == 3u );
		return vec2u( low & ( ( 1u << indexBits ) - 1u ), ( kind << 30u ) | ( ( high & 0x3fffu ) << ( 32u - indexBits ) ) | ( low >> indexBits ) );

	}
`;

export function getShapecastFn( bvhData, options ) {

	// TODO: test with and verify use with TSL Fn - both passing them as arguments,
	// calling the function from a TSL Fn.
	// TODO: revisit the semantics and mental model of "transformShapeFn" and "transformResultFn".
	// Are they "before" and "after" hooks? Should they include words implying a direction of transform?
	// eg "toLocal" / "toWorld"?
	const {
		name = `bvh_shapecast_fn_${ Math.random().toString( 36 ).substring( 2, 7 ) }`,
		shapeStruct,
		resultStruct = null,

		prefixFn = null,
		intersectsBoundsFn = null,
		boundsDistanceFn = null,
		nodeDistanceFn = null,
		octantFn = null,
		intersectRangeFn,
		transformShapeFn = null,
		transformResultFn = null,
		resetShapeFn = null,
	} = options;

	// these are proxy nodes, so they can be referenced before the storage buffers exist
	const { nodes, objects } = bvhData.storage;

	let prefixSnippet = '';
	if ( prefixFn ) {

		prefixSnippet = wgslTagCode/* wgsl */`${ prefixFn }();`;

	}

	// handle optional functions
	let transformResultSnippet = '';
	if ( transformResultFn ) {

		transformResultSnippet = wgslTagCode/* wgsl */`${ transformResultFn }( result, objectIndex );`;

	}

	let transformShapeSnippet = '';
	if ( transformShapeFn ) {

		transformShapeSnippet = wgslTagCode/* wgsl */`enterObject = ${ transformShapeFn }( &localShape, objectIndex );`;

	}

	let resetShapeSnippet = '';
	if ( resetShapeFn ) {

		resetShapeSnippet = wgslTagCode/* wgsl */`${ resetShapeFn }( objectIndex );`;

	}

	const resultPtrSnippet = resultStruct ? wgslTagCode/* wgsl */`result: ptr<function, ${ resultStruct }>` : '';
	const resultArg = resultStruct ? 'result' : '';

	// The distance to the bounds of each child of a node, four per vector, negative where they are
	// not intersected and for the unused children. "nodeDistanceFn" reads the quantized bounds itself.
	// The names are prefixed so they cannot shadow the callbacks.
	let distSnippet;
	if ( nodeDistanceFn ) {

		distSnippet = wgslTagCode/* wgsl */`let bvh_dist = ${ nodeDistanceFn }( localShape, node, ${ resultArg } );`;

	} else {

		const childDist = boundsDistanceFn ?
			wgslTagCode/* wgsl */`${ boundsDistanceFn }( localShape, bvh_box, ${ resultArg } )` :
			wgslTagCode/* wgsl */`f32( ${ intersectsBoundsFn }( localShape, bvh_box, ${ resultArg } ) != 0u ) - 1.0`;

		distSnippet = wgslTagCode/* wgsl */`
			var bvh_dist: array<vec4f, 2>;
			for ( var bvh_i = 0u; bvh_i < 8u; bvh_i ++ ) {

				let bvh_box = ${ childBox }( node, bvh_i );
				var bvh_d = - 1.0;
				if ( bvh_box.min[ 0 ] <= bvh_box.max[ 0 ] ) {

					bvh_d = ${ childDist };

				}

				bvh_dist[ bvh_i >> 2u ][ bvh_i & 3u ] = bvh_d;

			}
		`;

	}

	const octantSnippet = octantFn ? wgslTagCode/* wgsl */`${ octantFn }( localShape )` : '0u';

	// The TLAS and per-cluster BLAS are traversed with a single shared stack and loop. A thread
	// inside a cluster's BLAS ( using its transformed localShape ) and a thread still in the TLAS
	// run the same loop body, keeping SIMD lanes converged instead of recursing into a separate
	// BLAS fn.
	const tlasFn = wgslTagFn/* wgsl */`
		// fn
		fn ${ name }( shape: ${ shapeStruct }, ${ resultPtrSnippet } ) -> bool {

			${ prefixSnippet }

			var didHit = false;

			// The child being traversed, starting at the root node. The stack holds one entry per
			// node with children still to traverse: the node index above a bit per child, in the
			// order they are traversed.
			var isTLAS = true;
			var current = vec2u( 0u );
			var pointer: i32 = - 1;
			var stack: array<u32, ${ BVH_STACK_DEPTH }>;

			var blasDidHit: bool = false;
			var objectIndex: u32 = 0;
			var indexOffset: u32 = 0;
			var attributesOffset: u32 = 0;
			var localShape: ${ shapeStruct } = shape;

			// the stack depth the current cluster's BLAS drains back down to once it is complete
			var tlasReset: i32 = 0;

			loop {

				let isLeaf = current.y >= ${ LEAF_FLAG }u;
				if ( ! isLeaf ) {

					// test every child here
					let node = ${ nodes }[ current.x ];
					${ distSnippet }

					// The children are stored so that those a shape travelling towards octant 0 reaches
					// first come first. Flipping the bits of a child index that are set in the octant
					// of the shape gives the order for it, so permute the hit children into that order.
					var hits = dot( vec4u( bvh_dist[ 0 ] >= vec4f( 0.0 ) ), vec4u( 1u, 2u, 4u, 8u ) ) | dot( vec4u( bvh_dist[ 1 ] >= vec4f( 0.0 ) ), vec4u( 16u, 32u, 64u, 128u ) );
					let octant = ${ octantSnippet };
					hits = select( hits, ( ( hits & 0x55u ) << 1u ) | ( ( hits >> 1u ) & 0x55u ), ( octant & 1u ) != 0u );
					hits = select( hits, ( ( hits & 0x33u ) << 2u ) | ( ( hits >> 2u ) & 0x33u ), ( octant & 2u ) != 0u );
					hits = select( hits, ( ( hits & 0x0fu ) << 4u ) | ( hits >> 4u ), ( octant & 4u ) != 0u );

					// traverse the first child next and leave the others on the stack
					if ( hits != 0u ) {

						let others = hits & ( hits - 1u );
						if ( others != 0u ) {

							pointer = pointer + 1;
							stack[ pointer ] = ( current.x << 8u ) | others;

						}

						current = ${ getChild }( node, firstTrailingBit( hits ) ^ octant );
						continue;

					}

				} else if ( isTLAS ) {

					// the leaf encodes the object index in the low bits and the node index of
					// the cluster subtree, which is the BLAS entry node. Each TLAS leaf references
					// one cluster.
					objectIndex = current.y & 0x003fffffu;

					let objectRecord = ${ objects }[ objectIndex ];
					if ( objectRecord.visible != 0u ) {

						// Transform shape into object local space. A hook that returns false leaves
						// the shape and any per-object state untouched so the TLAS walk continues as is.
						var enterObject = true;
						localShape = shape;
						${ transformShapeSnippet }

						if ( enterObject ) {

							tlasReset = pointer;
							isTLAS = false;
							blasDidHit = false;

							// where the object's geometry starts, passed to the range function
							indexOffset = objectRecord.indexOffset;
							attributesOffset = objectRecord.attributesOffset;

							current = vec2u( current.x, 0u );
							continue;

						}

					}

				} else {

					let count = current.y & 0x0000ffffu;
					let offset = current.x;
					// Cast bool callbacks to u32 to preserve their existing hit / miss behavior.
					let rangeResult = u32( ${ intersectRangeFn }( localShape, offset, count, indexOffset, attributesOffset, ${ resultArg } ) );
					blasDidHit = rangeResult != ${ NOT_INTERSECTED }u || blasDidHit;
					if ( rangeResult == ${ STOP_TRAVERSAL }u ) {

						${ transformResultSnippet }
						${ resetShapeSnippet }
						return true;

					}

				}

				// The cluster's BLAS has drained back to its TLAS leaf. Finalize the cluster that
				// was just traversed and resume the TLAS.
				if ( ! isTLAS && tlasReset == pointer ) {

					if ( blasDidHit ) {

						blasDidHit = false;
						didHit = true;
						${ transformResultSnippet }

					}

					${ resetShapeSnippet }

					objectIndex = 0;
					isTLAS = true;
					localShape = shape;

				}

				// check if we've finished all nodes on the stack (or overrun the stack)
				if ( pointer < 0 || pointer >= i32( ${ BVH_STACK_DEPTH } ) ) {

					break;

				}

				// take the next nearest child of the node on top of the stack
				let entry = stack[ pointer ];
				let others = entry & ( entry - 1u ) & 0xffu;
				current = ${ getChild }( ${ nodes }[ entry >> 8u ], firstTrailingBit( entry ) ^ ${ octantSnippet } );
				if ( others == 0u ) {

					pointer = pointer - 1;

				} else {

					stack[ pointer ] = ( entry & 0xffffff00u ) | others;

				}

			}

			return didHit;

		}
	`;

	tlasFn.outputType = resultStruct;
	tlasFn.functionName = name;

	return tlasFn;

}

/** @import { StructTypeNode } from 'three/webgpu' */
/** @import { BVHComputeData } from '../BVHComputeData.js' */
import { DataUtils, Vector4 } from 'three';
import { BYTES_PER_NODE, UINT32_PER_NODE } from '../../core/Constants.js';
import { IS_LEAF } from '../../core/utils/nodeBufferUtils.js';

// The GPU node is the 80 byte compressed wide node of "Efficient Incoherent Ray Traversal on GPUs
// Through Compressed Wide BVHs" by Ylitie et al., as tinybvh lays it out in "BVH8_CWBVH":
// - the minimum of the bounds of its eight children
// - a word with the exponent of the quantization step of each axis and, in its top byte, a bit per
//   child that is a node
// - the index of its first child node. The child nodes of a node follow each other, so a child is
//   found by counting the node bits below its own.
// - the index of its first primitive. The primitives of the leaf children of a node follow each other.
// - a byte of meta data per child: 0 for an unused child, "0x20 | ( 24 + slot )" for a node, and for
//   a leaf its primitive count in unary in the top 3 bits above the offset of its first primitive
// - the bounds of each child quantized to 8 bits per axis: eight bytes with the minimums on x, then
//   on y and z, then the maximums. An unused child has a minimum above its maximum.
// A leaf holds at most three primitives. A child is in the slot with the bit of each axis set that
// it lies further along than its siblings, x in bit 2, so a ray reaches the children roughly in slot
// order with the bits of the axes it travels down flipped.
export const NODE_WIDTH = 8;
export const GPU_BYTES_PER_NODE = 80;
const GPU_UINT32_PER_NODE = GPU_BYTES_PER_NODE / 4;
const EXPONENTS_OFFSET = 3;
const CHILD_BASE_OFFSET = 4;
const PRIMITIVE_BASE_OFFSET = 5;
const META_OFFSET = 24;
const BOUNDS_OFFSET = 32;
const MAX_LEAF_SIZE = 3;

// the traversal stack keeps a node index in 24 bits
const MAX_NODE_COUNT = 2 ** 24;

// scratch
const _def = /* @__PURE__ */ new Vector4();
const _vec = /* @__PURE__ */ new Vector4();
const _defArray = [ 0, 0, 0, 0 ];


// Returns how the binary tree of a root collapses into wide nodes with the lowest surface area
// heuristic cost, which is the total surface area of the wide nodes, following "Efficient
// Incoherent Ray Traversal on GPUs Through Compressed Wide BVHs" by Ylitie et al. Entry
// "8 * node + k - 1" is how many of the "k" child slots given to a node go to its left child, with
// the rest going to its right child, or 0 if the node takes one slot as a wide node of its own.
// Entry "8 * node" is the split of the eight slots of the node as a wide node.
const _collapseCache = /* @__PURE__ */ new WeakMap();

// The nodes of a root that subtrees are packed from, and where each was last packed. A subtree can
// lie inside another, as where one object enters a BVH at its root and another at its clusters. Each
// of these nodes is kept as a wide node of its own in every subtree around it, so an inner subtree
// is the nodes the outer one packed for it: the two then share their nodes and, as the triangles
// are packed in the order the nodes reference them, the one order of the triangles.
const _subtreeRoots = /* @__PURE__ */ new WeakMap();
const _noSubtreeRoots = { nodes: new Set(), signature: '', packed: new Map() };
const FORCED_NODE = 0x80000000;

/**
 * Sets the nodes of a root that subtrees are packed from. Call it before the subtrees are measured
 * with `getPackedSubtreeInfo` and packed.
 *
 * @private
 * @param {ArrayBuffer} root - A single BVH root's packed node buffer.
 * @param {Array<number>} nodes - Node indices of the subtree roots.
 * @returns {Set<number>} The nodes that lie inside no other subtree, which are the ones to pack.
 */
export function setSubtreeRoots( root, nodes ) {

	const rootU16 = new Uint16Array( root );
	const rootU32 = new Uint32Array( root );
	const sorted = [ ...new Set( nodes ) ].sort( ( a, b ) => a - b );
	_subtreeRoots.set( root, { nodes: new Set( sorted ), signature: sorted.join(), packed: new Map() } );

	// the nodes of a subtree follow its root, up to the last leaf down its right side
	const outer = new Set();
	let end = 0;
	for ( const node of sorted ) {

		if ( node < end ) continue;

		outer.add( node );
		end = node;
		while ( ! IS_LEAF( end * UINT32_PER_NODE * 2, rootU16 ) ) end += rootU32[ end * UINT32_PER_NODE + 6 ];
		end ++;

	}

	return outer;

}

/**
 * Returns the index a subtree root was packed at by the subtree around it.
 *
 * @private
 * @param {ArrayBuffer} root
 * @param {number} node
 * @returns {number}
 */
export function getPackedSubtreeIndex( root, node ) {

	return _subtreeRoots.get( root ).packed.get( node );

}

function getCollapse( root ) {

	// cached so a tree packs into the same nodes after a refit changes its bounds
	const subtreeRoots = _subtreeRoots.get( root ) || _noSubtreeRoots;
	const cached = _collapseCache.get( root );
	if ( cached && cached.signature === subtreeRoots.signature ) {

		return cached;

	}

	const rootU16 = new Uint16Array( root );
	const rootU32 = new Uint32Array( root );
	const rootF32 = new Float32Array( root );
	const nodeCount = root.byteLength / BYTES_PER_NODE;
	const cost = new Float32Array( NODE_WIDTH * nodeCount );
	const collapse = new Uint8Array( NODE_WIDTH * nodeCount );

	// children follow their parent in the buffer so they are visited first
	for ( let node = nodeCount - 1; node >= 0; node -- ) {

		const n32 = node * UINT32_PER_NODE;
		if ( IS_LEAF( n32 * 2, rootU16 ) ) continue;

		// the cost of giving the children of the node "k" slots between them
		const n4 = NODE_WIDTH * node;
		const l4 = NODE_WIDTH * ( node + 1 );
		const r4 = NODE_WIDTH * ( node + rootU32[ n32 + 6 ] );
		for ( let k = 2; k <= NODE_WIDTH; k ++ ) {

			cost[ n4 + k - 1 ] = Infinity;
			for ( let i = 1; i < k; i ++ ) {

				const c = cost[ l4 + i - 1 ] + cost[ r4 + k - i - 1 ];
				if ( c < cost[ n4 + k - 1 ] ) {

					cost[ n4 + k - 1 ] = c;
					collapse[ n4 + k - 1 ] = i;

				}

			}

		}

		// the cost of the node as a wide node
		const dx = rootF32[ n32 + 3 ] - rootF32[ n32 ];
		const dy = rootF32[ n32 + 4 ] - rootF32[ n32 + 1 ];
		const dz = rootF32[ n32 + 5 ] - rootF32[ n32 + 2 ];
		cost[ n4 ] = dx * dy + dy * dz + dz * dx + cost[ n4 + NODE_WIDTH - 1 ];
		collapse[ n4 ] = collapse[ n4 + NODE_WIDTH - 1 ];

		// use fewer of the slots where that costs less, and one slot for the root of a subtree
		for ( let k = 2; k <= NODE_WIDTH; k ++ ) {

			if ( cost[ n4 + k - 2 ] <= cost[ n4 + k - 1 ] || subtreeRoots.nodes.has( node ) ) {

				cost[ n4 + k - 1 ] = cost[ n4 + k - 2 ];
				collapse[ n4 + k - 1 ] = k === 2 || subtreeRoots.nodes.has( node ) ? 0 : collapse[ n4 + k - 2 ];

			}

		}

	}

	const result = { collapse, signature: subtreeRoots.signature, subtreeRoots };
	_collapseCache.set( root, result );
	return result;

}

// Writes the children of a wide node to "slots", "starts" and "counts": the source node, and for a
// leaf the range of its primitives. An unused slot has a source of - 1. The wide node replaces binary
// node "node", or where "count" is not 0 it is a leaf of "node" with more primitives than a leaf of
// the GPU node holds, which becomes a node of leaves with its bounds.
function getChildren( rootU16, rootU32, { collapse, subtreeRoots }, node, start, count, slots, starts, counts ) {

	slots.fill( - 1 );
	starts.fill( 0 );
	counts.fill( 0 );
	if ( count !== 0 ) {

		// leaves of up to three primitives, or eight parts to split further
		const parts = Math.min( NODE_WIDTH, Math.ceil( count / MAX_LEAF_SIZE ) );
		const size = count <= NODE_WIDTH * MAX_LEAF_SIZE ? MAX_LEAF_SIZE : Math.ceil( count / NODE_WIDTH );
		for ( let i = 0; i < parts; i ++ ) {

			slots[ i ] = node;
			starts[ i ] = start + i * size;
			counts[ i ] = Math.min( size, count - i * size );

		}

		return;

	}

	let used = 0;
	if ( IS_LEAF( node * UINT32_PER_NODE * 2, rootU16 ) ) {

		slots[ used ++ ] = node;

	} else {

		fill( node, NODE_WIDTH, collapse[ NODE_WIDTH * node ] );

	}

	for ( let i = 0; i < used; i ++ ) {

		const c32 = slots[ i ] * UINT32_PER_NODE;
		if ( IS_LEAF( c32 * 2, rootU16 ) ) {

			starts[ i ] = rootU32[ c32 + 6 ];
			counts[ i ] = rootU16[ c32 * 2 + 14 ];

			// a leaf that is the root of a subtree inside this one is kept as a node of its own
			if ( slots[ i ] !== node && subtreeRoots.nodes.has( slots[ i ] ) ) counts[ i ] |= FORCED_NODE;

		}

	}

	// A leaf with more primitives than a leaf of the GPU node holds takes the unused slots: it is
	// split in two halves of whole leaves with its bounds, as "SplitLeafs" of tinybvh does, largest first.
	while ( used < NODE_WIDTH ) {

		let largest = - 1;
		for ( let i = 0; i < used; i ++ ) {

			if ( counts[ i ] > MAX_LEAF_SIZE && counts[ i ] < FORCED_NODE && ( largest === - 1 || counts[ i ] > counts[ largest ] ) ) largest = i;

		}

		if ( largest === - 1 ) break;

		const leftCount = Math.floor( Math.ceil( counts[ largest ] / MAX_LEAF_SIZE ) / 2 ) * MAX_LEAF_SIZE;
		slots[ used ] = slots[ largest ];
		starts[ used ] = starts[ largest ] + leftCount;
		counts[ used ] = counts[ largest ] - leftCount;
		counts[ largest ] = leftCount;
		used ++;

	}

	function fill( node, k, leftSlots ) {

		if ( leftSlots === 0 ) {

			slots[ used ++ ] = node;
			return;

		}

		for ( let i = 0; i < 2; i ++ ) {

			const child = i === 0 ? node + 1 : node + rootU32[ node * UINT32_PER_NODE + 6 ];
			const childSlots = i === 0 ? leftSlots : k - leftSlots;
			const isSlot = childSlots === 1 || IS_LEAF( child * UINT32_PER_NODE * 2, rootU16 );
			fill( child, childSlots, isSlot ? 0 : collapse[ NODE_WIDTH * child + childSlots - 1 ] );

		}

	}

}

// whether a child from "getChildren" is a node: a binary node, or a leaf that is too large
function isNodeChild( rootU16, slot, count ) {

	return count > MAX_LEAF_SIZE || ( count === 0 && ! IS_LEAF( slot * UINT32_PER_NODE * 2, rootU16 ) );

}

/**
 * Returns the number of wide nodes the subtree of binary node "node" packs into, the number of
 * stack entries needed to traverse them, which is one per node above the child being traversed,
 * and the range of primitives under it.
 *
 * @private
 * @param {ArrayBuffer} root - A single BVH root's packed node buffer.
 * @param {number} [node=0] - Node index of the subtree root.
 * @returns {{nodeCount:number,stackDepth:number,primitiveOffset:number,primitiveCount:number}}
 */
export function getPackedSubtreeInfo( root, node = 0 ) {

	const rootU16 = new Uint16Array( root );
	const rootU32 = new Uint32Array( root );
	const collapse = getCollapse( root );
	let nodeCount = 0;
	let primitiveOffset = Infinity;
	let primitiveCount = 0;
	const stackDepth = visit( node, 0, 0 );
	return { nodeCount, stackDepth, primitiveOffset: primitiveCount === 0 ? 0 : primitiveOffset, primitiveCount };

	function visit( node, start, count ) {

		count &= ~ FORCED_NODE;
		const slots = new Int32Array( NODE_WIDTH );
		const starts = new Uint32Array( NODE_WIDTH );
		const counts = new Uint32Array( NODE_WIDTH );
		getChildren( rootU16, rootU32, collapse, node, start, count, slots, starts, counts );
		nodeCount ++;

		let stackDepth = 0;
		for ( let i = 0; i < NODE_WIDTH; i ++ ) {

			if ( slots[ i ] === - 1 ) continue;

			if ( isNodeChild( rootU16, slots[ i ], counts[ i ] ) ) {

				stackDepth = Math.max( stackDepth, 1 + visit( slots[ i ], starts[ i ], counts[ i ] ) );

			} else {

				primitiveOffset = Math.min( primitiveOffset, starts[ i ] );
				primitiveCount += counts[ i ];

			}

		}

		return stackDepth;

	}

}

// Moves the children of a wide node to the slots with the bit of each axis set that they lie further
// along than the middle of the node, x in bit 2, so a shape travelling up every axis reaches them
// roughly in slot order. This is the greedy ordering of "Efficient Incoherent Ray Traversal on GPUs
// Through Compressed Wide BVHs" by Ylitie et al. as "SlotPermutation" of tinybvh implements it: the
// child and slot that suit each other best are paired first.
const _slotScores = /* @__PURE__ */ new Float64Array( NODE_WIDTH * NODE_WIDTH );
const _slotChildren = /* @__PURE__ */ new Int32Array( NODE_WIDTH );
const _slotStarts = /* @__PURE__ */ new Uint32Array( NODE_WIDTH );
const _slotCounts = /* @__PURE__ */ new Uint32Array( NODE_WIDTH );
const _center = [ 0, 0, 0 ];
function orderSlots( rootF32, slots, starts, counts ) {

	let used = 0;
	for ( let i = 0; i < NODE_WIDTH; i ++ ) {

		if ( slots[ i ] === - 1 ) continue;

		_slotChildren[ used ] = slots[ i ];
		_slotStarts[ used ] = starts[ i ];
		_slotCounts[ used ] = counts[ i ];
		used ++;

	}

	// twice the middle of the bounds of the children
	for ( let c = 0; c < 3; c ++ ) {

		let min = Infinity;
		let max = - Infinity;
		for ( let i = 0; i < used; i ++ ) {

			min = Math.min( min, rootF32[ _slotChildren[ i ] * UINT32_PER_NODE + c ] );
			max = Math.max( max, rootF32[ _slotChildren[ i ] * UINT32_PER_NODE + c + 3 ] );

		}

		_center[ c ] = min + max;

	}

	for ( let i = 0; i < used; i ++ ) {

		const c32 = _slotChildren[ i ] * UINT32_PER_NODE;
		const x = rootF32[ c32 ] + rootF32[ c32 + 3 ] - _center[ 0 ];
		const y = rootF32[ c32 + 1 ] + rootF32[ c32 + 4 ] - _center[ 1 ];
		const z = rootF32[ c32 + 2 ] + rootF32[ c32 + 5 ] - _center[ 2 ];
		for ( let slot = 0; slot < NODE_WIDTH; slot ++ ) {

			_slotScores[ i * NODE_WIDTH + slot ] = ( slot & 4 ? x : - x ) + ( slot & 2 ? y : - y ) + ( slot & 1 ? z : - z );

		}

	}

	slots.fill( - 1 );
	let childrenLeft = ( 1 << used ) - 1;
	for ( let n = 0; n < used; n ++ ) {

		let best = - Infinity;
		let bestChild = 0;
		let bestSlot = 0;
		for ( let i = 0; i < used; i ++ ) {

			if ( ( childrenLeft >> i & 1 ) === 0 ) continue;

			for ( let slot = 0; slot < NODE_WIDTH; slot ++ ) {

				const score = _slotScores[ i * NODE_WIDTH + slot ];
				if ( slots[ slot ] === - 1 && score > best ) {

					best = score;
					bestChild = i;
					bestSlot = slot;

				}

			}

		}

		slots[ bestSlot ] = _slotChildren[ bestChild ];
		starts[ bestSlot ] = _slotStarts[ bestChild ];
		counts[ bestSlot ] = _slotCounts[ bestChild ];
		childrenLeft ^= 1 << bestChild;

	}

}

// The slot of each child of the wide nodes of a subtree in the order they are packed, kept so the
// children stay in their slots when the tree is packed again after a refit changes its bounds.
const _slotOrderCache = /* @__PURE__ */ new WeakMap();

// Packs the subtree of binary node "node" into wide nodes from node index "nodeWriteOffset", the
// children of a node following each other. The primitives are numbered in the order the nodes
// reference them, from the first primitive of the subtree, so those of the leaves of a node follow
// each other: "order", if given, is set to the primitive that goes at each of those positions, both
// offset by "primitiveOffset". A node stores "primitiveBase + primitiveStride * position" for its
// first primitive. "keepOrder" keeps the slots of the children for when the subtree is packed again,
// and "boundsOnly" then leaves the first primitive of each node in place.
function packNodes( root, node, nodeWriteOffset, target, options = {} ) {

	const { primitiveOffset = 0, order = null, primitiveBase = 0, primitiveStride = 1, keepOrder = false, boundsOnly = false } = options;
	const targetU8 = new Uint8Array( target );
	const targetU32 = new Uint32Array( target );
	const targetF32 = new Float32Array( target );
	const rootU16 = new Uint16Array( root );
	const rootU32 = new Uint32Array( root );
	const rootF32 = new Float32Array( root );
	const collapse = getCollapse( root );
	const { subtreeRoots } = collapse;

	if ( ! _slotOrderCache.has( root ) ) _slotOrderCache.set( root, new Map() );

	const slotOrders = _slotOrderCache.get( root );
	const cachedOrder = keepOrder ? slotOrders.get( node ) : undefined;
	const slotOrder = keepOrder && ! cachedOrder ? [] : null;
	let orderOffset = 0;

	let primitiveWriteOffset = getPackedSubtreeInfo( root, node ).primitiveOffset + primitiveOffset;
	visit( node, 0, 0, nodeWriteOffset ++ );
	if ( slotOrder ) slotOrders.set( node, new Int32Array( slotOrder ) );

	function visit( node, start, count, index ) {

		// where a subtree inside this one finds its nodes
		count &= ~ FORCED_NODE;
		if ( subtreeRoots.nodes.has( node ) && ! subtreeRoots.packed.has( node ) ) subtreeRoots.packed.set( node, index );

		if ( nodeWriteOffset > MAX_NODE_COUNT ) {

			throw new Error( 'packBVHBufferUtils: The BVH exceeds the limit of 2 ** 24 nodes.' );

		}

		const n32 = index * GPU_UINT32_PER_NODE;
		const slots = new Int32Array( NODE_WIDTH );
		const starts = new Uint32Array( NODE_WIDTH );
		const counts = new Uint32Array( NODE_WIDTH );
		getChildren( rootU16, rootU32, collapse, node, start, count, slots, starts, counts );

		// the leaf of an empty bvh has no bounds and is left unused
		for ( let i = 0; i < NODE_WIDTH; i ++ ) {

			const s32 = slots[ i ] * UINT32_PER_NODE;
			if ( slots[ i ] !== - 1 && rootF32[ s32 ] > rootF32[ s32 + 3 ] ) {

				slots[ i ] = - 1;

			}

		}

		// the parts of a leaf share its bounds and stay in the order of its primitives
		if ( cachedOrder ) {

			const from = slots.slice();
			const fromStarts = starts.slice();
			const fromCounts = counts.slice();
			for ( let i = 0; i < NODE_WIDTH; i ++ ) {

				const source = cachedOrder[ orderOffset + i ];
				slots[ i ] = source === - 1 ? - 1 : from[ source ];
				starts[ i ] = source === - 1 ? 0 : fromStarts[ source ];
				counts[ i ] = source === - 1 ? 0 : fromCounts[ source ];

			}

		} else if ( count === 0 ) {

			const from = slotOrder ? slots.slice() : null;
			const fromStarts = slotOrder ? starts.slice() : null;
			orderSlots( rootF32, slots, starts, counts );
			if ( slotOrder ) {

				// children are told apart by their source node and, for the parts of a leaf, their first primitive
				for ( let i = 0; i < NODE_WIDTH; i ++ ) slotOrder.push( slots[ i ] === - 1 ? - 1 : from.findIndex( ( v, k ) => v === slots[ i ] && fromStarts[ k ] === starts[ i ] ) );

			}

		} else if ( slotOrder ) {

			for ( let i = 0; i < NODE_WIDTH; i ++ ) slotOrder.push( slots[ i ] === - 1 ? - 1 : i );

		}

		orderOffset += NODE_WIDTH;

		let exponents = 0;
		for ( let c = 0; c < 3; c ++ ) {

			let min = Infinity;
			let max = - Infinity;
			for ( let i = 0; i < NODE_WIDTH; i ++ ) {

				if ( slots[ i ] === - 1 ) continue;

				const s32 = slots[ i ] * UINT32_PER_NODE;
				min = Math.min( min, rootF32[ s32 + c ] );
				max = Math.max( max, rootF32[ s32 + c + 3 ] );

			}

			if ( min > max ) {

				min = max = 0;

			}

			// the smallest power of two step that spans the children in 255 steps as the GPU computes it
			let exponent = Math.max( Math.ceil( Math.log2( ( max - min ) / 255 ) ), - 126 );
			while ( Math.fround( min + 255 * 2 ** exponent ) < max ) {

				exponent ++;

			}

			// round the bounds of each child outwards so they still contain it
			const step = 2 ** exponent;
			for ( let i = 0; i < NODE_WIDTH; i ++ ) {

				let qMin = 255;
				let qMax = 0;
				if ( slots[ i ] !== - 1 ) {

					const s32 = slots[ i ] * UINT32_PER_NODE;
					const childMin = rootF32[ s32 + c ];
					const childMax = rootF32[ s32 + c + 3 ];
					qMin = Math.min( Math.floor( ( childMin - min ) / step ), 255 );
					qMax = Math.max( Math.ceil( ( childMax - min ) / step ), 0 );
					while ( Math.fround( min + qMin * step ) > childMin ) qMin --;
					while ( Math.fround( min + qMax * step ) < childMax ) qMax ++;

				}

				targetU8[ n32 * 4 + BOUNDS_OFFSET + NODE_WIDTH * c + i ] = qMin;
				targetU8[ n32 * 4 + BOUNDS_OFFSET + NODE_WIDTH * ( c + 3 ) + i ] = qMax;

			}

			targetF32[ n32 + c ] = min;
			exponents |= ( exponent + 127 ) << ( 8 * c );

		}

		// the child nodes of this node follow each other, as do the primitives of its leaves
		let nodeBits = 0;
		let nodeChildren = 0;
		let leafPrimitives = 0;
		for ( let i = 0; i < NODE_WIDTH; i ++ ) {

			if ( slots[ i ] !== - 1 && isNodeChild( rootU16, slots[ i ], counts[ i ] ) ) {

				nodeBits |= 1 << i;
				nodeChildren ++;

			}

		}

		const childBase = nodeWriteOffset;
		const firstPrimitive = primitiveWriteOffset;
		nodeWriteOffset += nodeChildren;
		for ( let i = 0; i < NODE_WIDTH; i ++ ) {

			let meta = 0;
			if ( nodeBits >> i & 1 ) {

				meta = 0x20 | ( 24 + i );

			} else if ( slots[ i ] !== - 1 ) {

				const leafCount = counts[ i ];
				meta = ( ( 1 << leafCount ) - 1 ) << 5 | leafPrimitives;
				leafPrimitives += leafCount;
				if ( order ) {

					for ( let j = 0; j < leafCount; j ++ ) order[ primitiveWriteOffset + j ] = starts[ i ] + j + primitiveOffset;

				}

				primitiveWriteOffset += leafCount;

			}

			targetU8[ n32 * 4 + META_OFFSET + i ] = meta;

		}

		targetU32[ n32 + EXPONENTS_OFFSET ] = ( exponents | ( nodeBits << 24 ) ) >>> 0;
		targetU32[ n32 + CHILD_BASE_OFFSET ] = childBase;
		if ( ! boundsOnly ) targetU32[ n32 + PRIMITIVE_BASE_OFFSET ] = primitiveBase + primitiveStride * firstPrimitive;

		let child = 0;
		for ( let i = 0; i < NODE_WIDTH; i ++ ) {

			if ( nodeBits >> i & 1 ) {

				visit( slots[ i ], starts[ i ], counts[ i ], childBase + child ++ );

			}

		}

	}

}

// resolve an indirect buffer into a flat triangle index array
function dereferenceIndex( indexAttr, indirectBuffer ) {

	const indexArray = indexAttr ? indexAttr.array : null;
	const result = new Uint32Array( indirectBuffer.length * 3 );
	for ( let i = 0, l = indirectBuffer.length; i < l; i ++ ) {

		const i3 = 3 * i;
		const v3 = 3 * indirectBuffer[ i ];
		for ( let c = 0; c < 3; c ++ ) {

			result[ i3 + c ] = indexArray ? indexArray[ v3 + c ] : v3 + c;

		}

	}

	return result;

}

/**
 * Packs the TLAS into the shared node buffer. Its primitives are numbered in the order the nodes
 * reference them, and a record of two words is written per primitive in that order to "records":
 * the node the GPU enters its BLAS at and its object index.
 *
 * @private
 * @param {Object} bvh
 * @param {Array|null} primitiveInfo - Per-primitive `{ objectIndex, nodeOffset }` to write the records
 * from. Pass null to write only the node bounds, as when refreshing a refit tree whose topology is
 * unchanged.
 * @param {number} nodeWriteOffset
 * @param {ArrayBuffer} target
 * @param {Uint32Array|null} records - Where the records are written.
 * @param {number} recordsOffset - The index of the first record in the buffer the GPU reads them from, in words.
 */
export function appendBVHData( bvh, primitiveInfo, nodeWriteOffset, target, records = null, recordsOffset = 0 ) {

	const root = bvh._roots[ 0 ];
	const order = primitiveInfo && new Uint32Array( primitiveInfo.length );
	packNodes( root, 0, nodeWriteOffset, target, { order, primitiveBase: recordsOffset, primitiveStride: 2, keepOrder: true, boundsOnly: ! primitiveInfo } );
	if ( primitiveInfo ) {

		for ( let i = 0; i < order.length; i ++ ) {

			const { objectIndex, nodeOffset } = primitiveInfo[ order[ i ] ];
			records[ 2 * i ] = nodeOffset;
			records[ 2 * i + 1 ] = objectIndex;

		}

	}

}

/**
 * Returns the range of primitives under a BVH root, from its leaves.
 *
 * @private
 * @param {ArrayBuffer} root - A single BVH root's packed node buffer.
 * @returns {{offset:number,count:number}}
 */
export function getRootPrimitiveRange( root ) {

	const rootBuffer16 = new Uint16Array( root );
	const rootBuffer32 = new Uint32Array( root );
	let offset = Infinity;
	let count = 0;
	for ( let n32 = 0, l = rootBuffer32.length; n32 < l; n32 += UINT32_PER_NODE ) {

		if ( IS_LEAF( n32 * 2, rootBuffer16 ) ) {

			offset = Math.min( offset, rootBuffer32[ n32 + 6 ] );
			count += rootBuffer16[ n32 * 2 + 14 ];

		}

	}

	return { offset: count === 0 ? 0 : offset, count };

}

/**
 * Packs the subtree of a BVH root into the shared node buffer, rebasing leaf triangle offsets by
 * "geometryOffset". The triangles are numbered in the order the nodes reference them, and "order" is
 * set to the triangle that goes at each of those positions.
 *
 * @private
 * @param {ArrayBuffer} root - The BVH root's packed node buffer.
 * @param {number} subtreeStart - Node index of the subtree root.
 * @param {number} geometryOffset - Triangle base added to leaf offsets.
 * @param {number} nodeWriteOffset - Node index in "target" to write the subtree root to.
 * @param {ArrayBuffer} target
 * @param {Uint32Array} order - The triangle at each position of the packed index data.
 */
export function appendBVHSubtree( root, subtreeStart, geometryOffset, nodeWriteOffset, target, order ) {

	packNodes( root, subtreeStart, nodeWriteOffset, target, { primitiveOffset: geometryOffset, order } );

}

/**
 * Writes the triangle index data for a BVH's geometry into the shared index buffer, rebasing the
 * indices into the packed attribute buffer. The triangles are written in "order", the triangle of
 * the BVH at each position.
 *
 * @private
 * @param {Object} bvh
 * @param {{start:number,count:number,vertexStart:number}} range
 * @param {number} valueOffset
 * @param {number} writeOffset
 * @param {Uint32Array} target
 * @param {Uint32Array} order
 */
export function appendIndexData( bvh, range, valueOffset, writeOffset, target, order ) {

	const { geometry } = bvh;
	const { start, vertexStart } = range;
	const dereferencedIndex = bvh.indirect ? dereferenceIndex( geometry.index, bvh._indirectBuffer ) : null;
	const index = geometry.index;
	for ( let i = 0, l = order.length; i < l; i ++ ) {

		const from = 3 * order[ i ];
		for ( let c = 0; c < 3; c ++ ) {

			let value;
			if ( dereferencedIndex ) value = dereferencedIndex[ from + c ] - vertexStart;
			else if ( index ) value = index.getX( from + c + start ) - vertexStart;
			else value = from + c + start;

			target[ 3 * i + c + writeOffset ] = value + valueOffset;

		}

	}

}

/**
 * Expands the index data of a geometry in place into a record per triangle that holds its positions
 * beside its vertex indices, as three vec4: the edge from the first vertex to the second, the edge to
 * the third and the first vertex, each followed by the index of the first, second and third vertex.
 * The index data is "triangleCount * 3" words at "offset" of "target" and the records take four times that.
 *
 * @private
 * @param {number} triangleCount
 * @param {number} offset - Where the index data starts in "target", in 32-bit words.
 * @param {Float32Array} attributes - The packed vertex attributes the indices refer to.
 * @param {AttributeLayout} layout
 * @param {Uint32Array} target
 */
export function inlineTriangleData( triangleCount, offset, attributes, layout, target ) {

	const position = layout.members.find( member => member.name === 'position' ).offset;
	const { stride } = layout;
	const floats = new Float32Array( target.buffer, target.byteOffset, target.length );

	// back to front, so a record never overwrites the indices of a triangle still to expand
	for ( let i = triangleCount - 1; i >= 0; i -- ) {

		const i0 = target[ offset + i * 3 ];
		const i1 = target[ offset + i * 3 + 1 ];
		const i2 = target[ offset + i * 3 + 2 ];
		const a = i0 * stride + position;
		const b = i1 * stride + position;
		const c = i2 * stride + position;
		const record = offset + i * 12;
		for ( let j = 0; j < 3; j ++ ) {

			floats[ record + j ] = attributes[ b + j ] - attributes[ a + j ];
			floats[ record + 4 + j ] = attributes[ c + j ] - attributes[ a + j ];
			floats[ record + 8 + j ] = attributes[ a + j ];

		}

		target[ record + 3 ] = i0;
		target[ record + 7 ] = i1;
		target[ record + 11 ] = i2;

	}

}

/**
 * An attribute in the packed per-vertex layout.
 *
 * @typedef {Object} AttributeLayoutMember
 * @property {string} name - Geometry attribute name.
 * @property {string} type - Attribute type, eg "vec3f" or "oct16".
 * @property {string} structType - WGSL type of the unpacked value in the attribute struct.
 * @property {number} offset - Offset within the vertex in 32-bit words.
 * @property {number} size - Size in 32-bit words.
 */

/**
 * The tightly packed per-vertex attribute layout, as in `BVHComputeData.attributeLayout`.
 *
 * @typedef {Object} AttributeLayout
 * @property {Array<AttributeLayoutMember>} members - Attributes in declaration order.
 * @property {number} stride - Vertex stride in 32-bit words.
 */

// size in 32-bit words of each supported attribute type and the struct type it unpacks to. "oct16"
// octahedron-encodes a direction plus the sign of w into one word, "2x16float" and "4x16float" store
// two and four half floats.
const ATTRIBUTE_TYPES = {
	f32: { size: 1, structType: 'f32' },
	vec2f: { size: 2, structType: 'vec2f' },
	vec3f: { size: 3, structType: 'vec3f' },
	vec4f: { size: 4, structType: 'vec4f' },
	oct16: { size: 1, structType: 'vec4f' },
	'2x16float': { size: 1, structType: 'vec2f' },
	'4x16float': { size: 2, structType: 'vec4f' },
};

/**
 * Returns the tightly packed layout of the per-vertex attributes: each member's offset and size in
 * 32-bit words, in declaration order and without padding, and the vertex stride in words.
 *
 * @private
 * @param {Record<string,string>} attributes - Attribute name to attribute type map.
 * @returns {AttributeLayout}
 */
export function getAttributeLayout( attributes ) {

	const members = [];
	let stride = 0;
	for ( const name in attributes ) {

		const type = attributes[ name ];
		const info = ATTRIBUTE_TYPES[ type ];
		if ( ! info ) {

			throw new Error( `BVHComputeData: Unsupported attribute type "${ type }" for "${ name }".` );

		}

		const { size, structType } = info;
		members.push( { name, type, structType, offset: stride, size } );
		stride += size;

	}

	return { members, stride };

}

/**
 * Writes a BVH's per-vertex attributes into the shared attribute buffer at the offsets given by the
 * layout, filling missing attributes with their defaults and applying bone transforms for skinned meshes.
 *
 * @private
 * @param {Object} bvh
 * @param {{vertexStart:number,vertexCount:number}} range
 * @param {number} writeOffset
 * @param {Float32Array} target
 * @param {AttributeLayout} layout - From `getAttributeLayout`.
 * @param {BVHComputeData} bvhData - Provides per-attribute defaults via `getDefaultAttributeValue`.
 */
export function appendGeometryData( bvh, range, writeOffset, target, layout, bvhData ) {

	// if "mesh" is present then it is assumed to be a SkinnedMeshBVH
	const { geometry, mesh = null } = bvh;
	const { vertexStart, vertexCount } = range;
	const { members, stride } = layout;
	const words = new Uint32Array( target.buffer, target.byteOffset, target.length );
	members.forEach( ( { name, type, structType, offset, size } ) => {

		const attr = geometry.attributes[ name ];
		bvhData.getDefaultAttributeValue( name, _def );

		const isSkinned = mesh && ( name === 'position' || name === 'normal' || name === 'tangent' );

		// copy straight from the backing array since per-vertex accessors dominate update time on large
		// scenes. Normalized, half float, skinned and packed values need the accessor path below to be converted.
		const isPacked = structType !== type;
		if ( attr && ! isSkinned && ! isPacked && ! attr.normalized && ! attr.isFloat16BufferAttribute ) {

			const { itemSize } = attr;
			const array = attr.isInterleavedBufferAttribute ? attr.data.array : attr.array;
			const attrStride = attr.isInterleavedBufferAttribute ? attr.data.stride : itemSize;
			const attrOffset = attr.isInterleavedBufferAttribute ? attr.offset : 0;
			const copyCount = Math.min( itemSize, size );
			_def.toArray( _defArray );

			for ( let i = 0; i < vertexCount; i ++ ) {

				const readIndex = ( i + vertexStart ) * attrStride + attrOffset;
				const writeIndex = ( writeOffset + i ) * stride + offset;
				for ( let c = 0; c < size; c ++ ) {

					target[ writeIndex + c ] = c < copyCount ? array[ readIndex + c ] : _defArray[ c ];

				}

			}

			return;

		}

		for ( let i = 0; i < vertexCount; i ++ ) {

			if ( attr ) {

				_vec.fromBufferAttribute( attr, i + vertexStart );

				switch ( attr.itemSize ) {

					case 1:
						_vec.y = _def.y;
						_vec.z = _def.z;
						_vec.w = _def.w;
						break;
					case 2:
						_vec.z = _def.z;
						_vec.w = _def.w;
						break;
					case 3:
						_vec.w = _def.w;
						break;

				}

				if ( isSkinned ) {

					mesh.applyBoneTransform( i + vertexStart, _vec );

				}

			} else {

				_vec.copy( _def );

			}

			const writeIndex = ( writeOffset + i ) * stride + offset;
			if ( type === 'oct16' ) {

				words[ writeIndex ] = packOct16( _vec );

			} else if ( type === '2x16float' ) {

				words[ writeIndex ] = toHalfFloat( _vec.x ) | ( toHalfFloat( _vec.y ) << 16 );

			} else if ( type === '4x16float' ) {

				words[ writeIndex ] = toHalfFloat( _vec.x ) | ( toHalfFloat( _vec.y ) << 16 );
				words[ writeIndex + 1 ] = toHalfFloat( _vec.z ) | ( toHalfFloat( _vec.w ) << 16 );

			} else {

				for ( let c = 0; c < size; c ++ ) {

					target[ writeIndex + c ] = _vec.getComponent( c );

				}

			}

		}

	} );

}

// clamped first since DataUtils.toHalfFloat warns on every out of range value
function toHalfFloat( v ) {

	return DataUtils.toHalfFloat( Math.max( - 65504, Math.min( 65504, v ) ) );

}

/**
 * Octahedron-encodes the direction of a vector's xyz into one word: u as snorm16 in the low bits,
 * v as a 15-bit snorm above it, and the sign of w in the top bit. Unpacked in `getVertexFn`. Only
 * the direction and the sign of w are kept, so a zero vector unpacks to ( 0, 0, 1, 1 ).
 *
 * @private
 * @param {Vector4} v
 * @returns {number}
 */
export function packOct16( v ) {

	const { x, y, z, w } = v;
	const l1 = Math.abs( x ) + Math.abs( y ) + Math.abs( z );
	let u = l1 === 0 ? 0 : x / l1;
	let t = l1 === 0 ? 0 : y / l1;
	if ( z < 0 ) {

		// fold the lower hemisphere over the diagonals
		const pu = u;
		u = ( 1 - Math.abs( t ) ) * ( pu >= 0 ? 1 : - 1 );
		t = ( 1 - Math.abs( pu ) ) * ( t >= 0 ? 1 : - 1 );

	}

	const qu = Math.round( Math.max( - 1, Math.min( 1, u ) ) * 32767 );
	const qv = Math.round( Math.max( - 1, Math.min( 1, t ) ) * 16383 );
	return ( ( qu & 0xffff ) | ( ( qv & 0x7fff ) << 16 ) | ( w < 0 ? 0x80000000 : 0 ) ) >>> 0;

}

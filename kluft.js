import * as T from './kluft-three.js';
const {
	AnimationClip,
	Bone,
	Box3,
	BufferAttribute,
	BufferGeometry,
	ClampToEdgeWrapping,
	Color,
	ColorManagement,
	DirectionalLight,
	DoubleSide,
	FileLoader,
	FrontSide,
	Group,
	ImageBitmapLoader,
	InstancedMesh,
	InterleavedBuffer,
	InterleavedBufferAttribute,
	Interpolant,
	InterpolateDiscrete,
	InterpolateLinear,
	Line,
	LineBasicMaterial,
	LineLoop,
	LineSegments,
	LinearFilter,
	LinearMipmapLinearFilter,
	LinearMipmapNearestFilter,
	LinearSRGBColorSpace,
	Loader,
	LoaderUtils,
	Material,
	MathUtils,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	MeshStandardMaterial,
	MirroredRepeatWrapping,
	NearestFilter,
	NearestMipmapLinearFilter,
	NearestMipmapNearestFilter,
	NumberKeyframeTrack,
	Object3D,
	OrthographicCamera,
	PerspectiveCamera,
	PointLight,
	Points,
	PointsMaterial,
	PropertyBinding,
	Quaternion,
	QuaternionKeyframeTrack,
	RepeatWrapping,
	Skeleton,
	SkinnedMesh,
	Sphere,
	SpotLight,
	Texture,
	TextureLoader,
	TriangleFanDrawMode,
	TriangleStripDrawMode,
	Vector2,
	Vector3,
	VectorKeyframeTrack,
	SRGBColorSpace,
	InstancedBufferAttribute
} = T;
const toTrianglesDrawMode=g=>g;

class GLTFLoader extends Loader {

	constructor( manager ) {

		super( manager );

		this.dracoLoader = null;
		this.ktx2Loader = null;
		this.meshoptDecoder = null;

		this.pluginCallbacks = [];

		this.register( function ( parser ) {

			return new GLTFMaterialsClearcoatExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsDispersionExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFTextureBasisUExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFTextureWebPExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFTextureAVIFExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsSheenExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsTransmissionExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsVolumeExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsIorExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsEmissiveStrengthExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsSpecularExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsIridescenceExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsAnisotropyExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMaterialsBumpExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFLightsExtension( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMeshoptCompression( parser );

		} );

		this.register( function ( parser ) {

			return new GLTFMeshGpuInstancing( parser );

		} );

	}

	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		let resourcePath;

		if ( this.resourcePath !== '' ) {

			resourcePath = this.resourcePath;

		} else if ( this.path !== '' ) {

			// If a base path is set, resources will be relative paths from that plus the relative path of the gltf file
			// Example  path = 'https://my-cnd-server.com/', url = 'assets/models/model.gltf'
			// resourcePath = 'https://my-cnd-server.com/assets/models/'
			// referenced resource 'model.bin' will be loaded from 'https://my-cnd-server.com/assets/models/model.bin'
			// referenced resource '../textures/texture.png' will be loaded from 'https://my-cnd-server.com/assets/textures/texture.png'
			const relativeUrl = LoaderUtils.extractUrlBase( url );
			resourcePath = LoaderUtils.resolveURL( relativeUrl, this.path );

		} else {

			resourcePath = LoaderUtils.extractUrlBase( url );

		}

		// Tells the LoadingManager to track an extra item, which resolves after
		// the model is fully loaded. This means the count of items loaded will
		// be incorrect, but ensures manager.onLoad() does not fire early.
		this.manager.itemStart( url );

		const _onError = function ( e ) {

			if ( onError ) {

				onError( e );

			} else {

				console.error( e );

			}

			scope.manager.itemError( url );
			scope.manager.itemEnd( url );

		};

		const loader = new FileLoader( this.manager );

		loader.setPath( this.path );
		loader.setResponseType( 'arraybuffer' );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );

		loader.load( url, function ( data ) {

			try {

				scope.parse( data, resourcePath, function ( gltf ) {

					onLoad( gltf );

					scope.manager.itemEnd( url );

				}, _onError );

			} catch ( e ) {

				_onError( e );

			}

		}, onProgress, _onError );

	}

	setDRACOLoader( dracoLoader ) {

		this.dracoLoader = dracoLoader;
		return this;

	}

	setKTX2Loader( ktx2Loader ) {

		this.ktx2Loader = ktx2Loader;
		return this;

	}

	setMeshoptDecoder( meshoptDecoder ) {

		this.meshoptDecoder = meshoptDecoder;
		return this;

	}

	register( callback ) {

		if ( this.pluginCallbacks.indexOf( callback ) === - 1 ) {

			this.pluginCallbacks.push( callback );

		}

		return this;

	}

	unregister( callback ) {

		if ( this.pluginCallbacks.indexOf( callback ) !== - 1 ) {

			this.pluginCallbacks.splice( this.pluginCallbacks.indexOf( callback ), 1 );

		}

		return this;

	}

	parse( data, path, onLoad, onError ) {

		let json;
		const extensions = {};
		const plugins = {};
		const textDecoder = new TextDecoder();

		if ( typeof data === 'string' ) {

			json = JSON.parse( data );

		} else if ( data instanceof ArrayBuffer ) {

			const magic = textDecoder.decode( new Uint8Array( data, 0, 4 ) );

			if ( magic === BINARY_EXTENSION_HEADER_MAGIC ) {

				try {

					extensions[ EXTENSIONS.KHR_BINARY_GLTF ] = new GLTFBinaryExtension( data );

				} catch ( error ) {

					if ( onError ) onError( error );
					return;

				}

				json = JSON.parse( extensions[ EXTENSIONS.KHR_BINARY_GLTF ].content );

			} else {

				json = JSON.parse( textDecoder.decode( data ) );

			}

		} else {

			json = data;

		}

		if ( json.asset === undefined || json.asset.version[ 0 ] < 2 ) {

			if ( onError ) onError( new Error( 'THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported.' ) );
			return;

		}

		const parser = new GLTFParser( json, {

			path: path || this.resourcePath || '',
			crossOrigin: this.crossOrigin,
			requestHeader: this.requestHeader,
			manager: this.manager,
			ktx2Loader: this.ktx2Loader,
			meshoptDecoder: this.meshoptDecoder

		} );

		parser.fileLoader.setRequestHeader( this.requestHeader );

		for ( let i = 0; i < this.pluginCallbacks.length; i ++ ) {

			const plugin = this.pluginCallbacks[ i ]( parser );

			if ( ! plugin.name ) console.error( 'THREE.GLTFLoader: Invalid plugin found: missing name' );

			plugins[ plugin.name ] = plugin;

			// Workaround to avoid determining as unknown extension
			// in addUnknownExtensionsToUserData().
			// Remove this workaround if we move all the existing
			// extension handlers to plugin system
			extensions[ plugin.name ] = true;

		}

		if ( json.extensionsUsed ) {

			for ( let i = 0; i < json.extensionsUsed.length; ++ i ) {

				const extensionName = json.extensionsUsed[ i ];
				const extensionsRequired = json.extensionsRequired || [];

				switch ( extensionName ) {

					case EXTENSIONS.KHR_MATERIALS_UNLIT:
						extensions[ extensionName ] = new GLTFMaterialsUnlitExtension();
						break;

					case EXTENSIONS.KHR_DRACO_MESH_COMPRESSION:
						extensions[ extensionName ] = new GLTFDracoMeshCompressionExtension( json, this.dracoLoader );
						break;

					case EXTENSIONS.KHR_TEXTURE_TRANSFORM:
						extensions[ extensionName ] = new GLTFTextureTransformExtension();
						break;

					case EXTENSIONS.KHR_MESH_QUANTIZATION:
						extensions[ extensionName ] = new GLTFMeshQuantizationExtension();
						break;

					default:

						if ( extensionsRequired.indexOf( extensionName ) >= 0 && plugins[ extensionName ] === undefined ) {

							console.warn( 'THREE.GLTFLoader: Unknown extension "' + extensionName + '".' );

						}

				}

			}

		}

		parser.setExtensions( extensions );
		parser.setPlugins( plugins );
		parser.parse( onLoad, onError );

	}

	parseAsync( data, path ) {

		const scope = this;

		return new Promise( function ( resolve, reject ) {

			scope.parse( data, path, resolve, reject );

		} );

	}

}

/* GLTFREGISTRY */

function GLTFRegistry() {

	let objects = {};

	return	{

		get: function ( key ) {

			return objects[ key ];

		},

		add: function ( key, object ) {

			objects[ key ] = object;

		},

		remove: function ( key ) {

			delete objects[ key ];

		},

		removeAll: function () {

			objects = {};

		}

	};

}

/*********************************/
/********** EXTENSIONS ***********/
/*********************************/

const EXTENSIONS = {
	KHR_BINARY_GLTF: 'KHR_binary_glTF',
	KHR_DRACO_MESH_COMPRESSION: 'KHR_draco_mesh_compression',
	KHR_LIGHTS_PUNCTUAL: 'KHR_lights_punctual',
	KHR_MATERIALS_CLEARCOAT: 'KHR_materials_clearcoat',
	KHR_MATERIALS_DISPERSION: 'KHR_materials_dispersion',
	KHR_MATERIALS_IOR: 'KHR_materials_ior',
	KHR_MATERIALS_SHEEN: 'KHR_materials_sheen',
	KHR_MATERIALS_SPECULAR: 'KHR_materials_specular',
	KHR_MATERIALS_TRANSMISSION: 'KHR_materials_transmission',
	KHR_MATERIALS_IRIDESCENCE: 'KHR_materials_iridescence',
	KHR_MATERIALS_ANISOTROPY: 'KHR_materials_anisotropy',
	KHR_MATERIALS_UNLIT: 'KHR_materials_unlit',
	KHR_MATERIALS_VOLUME: 'KHR_materials_volume',
	KHR_TEXTURE_BASISU: 'KHR_texture_basisu',
	KHR_TEXTURE_TRANSFORM: 'KHR_texture_transform',
	KHR_MESH_QUANTIZATION: 'KHR_mesh_quantization',
	KHR_MATERIALS_EMISSIVE_STRENGTH: 'KHR_materials_emissive_strength',
	EXT_MATERIALS_BUMP: 'EXT_materials_bump',
	EXT_TEXTURE_WEBP: 'EXT_texture_webp',
	EXT_TEXTURE_AVIF: 'EXT_texture_avif',
	EXT_MESHOPT_COMPRESSION: 'EXT_meshopt_compression',
	EXT_MESH_GPU_INSTANCING: 'EXT_mesh_gpu_instancing'
};

/**
 * Punctual Lights Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_lights_punctual
 */
class GLTFLightsExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_LIGHTS_PUNCTUAL;

		// Object3D instance caches
		this.cache = { refs: {}, uses: {} };

	}

	_markDefs() {

		const parser = this.parser;
		const nodeDefs = this.parser.json.nodes || [];

		for ( let nodeIndex = 0, nodeLength = nodeDefs.length; nodeIndex < nodeLength; nodeIndex ++ ) {

			const nodeDef = nodeDefs[ nodeIndex ];

			if ( nodeDef.extensions
					&& nodeDef.extensions[ this.name ]
					&& nodeDef.extensions[ this.name ].light !== undefined ) {

				parser._addNodeRef( this.cache, nodeDef.extensions[ this.name ].light );

			}

		}

	}

	_loadLight( lightIndex ) {

		const parser = this.parser;
		const cacheKey = 'light:' + lightIndex;
		let dependency = parser.cache.get( cacheKey );

		if ( dependency ) return dependency;

		const json = parser.json;
		const extensions = ( json.extensions && json.extensions[ this.name ] ) || {};
		const lightDefs = extensions.lights || [];
		const lightDef = lightDefs[ lightIndex ];
		let lightNode;

		const color = new Color( 0xffffff );

		if ( lightDef.color !== undefined ) color.setRGB( lightDef.color[ 0 ], lightDef.color[ 1 ], lightDef.color[ 2 ], LinearSRGBColorSpace );

		const range = lightDef.range !== undefined ? lightDef.range : 0;

		switch ( lightDef.type ) {

			case 'directional':
				lightNode = new DirectionalLight( color );
				lightNode.target.position.set( 0, 0, - 1 );
				lightNode.add( lightNode.target );
				break;

			case 'point':
				lightNode = new PointLight( color );
				lightNode.distance = range;
				break;

			case 'spot':
				lightNode = new SpotLight( color );
				lightNode.distance = range;
				// Handle spotlight properties.
				lightDef.spot = lightDef.spot || {};
				lightDef.spot.innerConeAngle = lightDef.spot.innerConeAngle !== undefined ? lightDef.spot.innerConeAngle : 0;
				lightDef.spot.outerConeAngle = lightDef.spot.outerConeAngle !== undefined ? lightDef.spot.outerConeAngle : Math.PI / 4.0;
				lightNode.angle = lightDef.spot.outerConeAngle;
				lightNode.penumbra = 1.0 - lightDef.spot.innerConeAngle / lightDef.spot.outerConeAngle;
				lightNode.target.position.set( 0, 0, - 1 );
				lightNode.add( lightNode.target );
				break;

			default:
				throw new Error( 'THREE.GLTFLoader: Unexpected light type: ' + lightDef.type );

		}

		// Some lights (e.g. spot) default to a position other than the origin. Reset the position
		// here, because node-level parsing will only override position if explicitly specified.
		lightNode.position.set( 0, 0, 0 );

		lightNode.decay = 2;

		assignExtrasToUserData( lightNode, lightDef );

		if ( lightDef.intensity !== undefined ) lightNode.intensity = lightDef.intensity;

		lightNode.name = parser.createUniqueName( lightDef.name || ( 'light_' + lightIndex ) );

		dependency = Promise.resolve( lightNode );

		parser.cache.add( cacheKey, dependency );

		return dependency;

	}

	getDependency( type, index ) {

		if ( type !== 'light' ) return;

		return this._loadLight( index );

	}

	createNodeAttachment( nodeIndex ) {

		const self = this;
		const parser = this.parser;
		const json = parser.json;
		const nodeDef = json.nodes[ nodeIndex ];
		const lightDef = ( nodeDef.extensions && nodeDef.extensions[ this.name ] ) || {};
		const lightIndex = lightDef.light;

		if ( lightIndex === undefined ) return null;

		return this._loadLight( lightIndex ).then( function ( light ) {

			return parser._getNodeRef( self.cache, lightIndex, light );

		} );

	}

}

/**
 * Unlit Materials Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_unlit
 */
class GLTFMaterialsUnlitExtension {

	constructor() {

		this.name = EXTENSIONS.KHR_MATERIALS_UNLIT;

	}

	getMaterialType() {

		return MeshBasicMaterial;

	}

	extendParams( materialParams, materialDef, parser ) {

		const pending = [];

		materialParams.color = new Color( 1.0, 1.0, 1.0 );
		materialParams.opacity = 1.0;

		const metallicRoughness = materialDef.pbrMetallicRoughness;

		if ( metallicRoughness ) {

			if ( Array.isArray( metallicRoughness.baseColorFactor ) ) {

				const array = metallicRoughness.baseColorFactor;

				materialParams.color.setRGB( array[ 0 ], array[ 1 ], array[ 2 ], LinearSRGBColorSpace );
				materialParams.opacity = array[ 3 ];

			}

			if ( metallicRoughness.baseColorTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'map', metallicRoughness.baseColorTexture, SRGBColorSpace ) );

			}

		}

		return Promise.all( pending );

	}

}

/**
 * Materials Emissive Strength Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/blob/5768b3ce0ef32bc39cdf1bef10b948586635ead3/extensions/2.0/Khronos/KHR_materials_emissive_strength/README.md
 */
class GLTFMaterialsEmissiveStrengthExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_EMISSIVE_STRENGTH;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const emissiveStrength = materialDef.extensions[ this.name ].emissiveStrength;

		if ( emissiveStrength !== undefined ) {

			materialParams.emissiveIntensity = emissiveStrength;

		}

		return Promise.resolve();

	}

}

/**
 * Clearcoat Materials Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_clearcoat
 */
class GLTFMaterialsClearcoatExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_CLEARCOAT;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		if ( extension.clearcoatFactor !== undefined ) {

			materialParams.clearcoat = extension.clearcoatFactor;

		}

		if ( extension.clearcoatTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'clearcoatMap', extension.clearcoatTexture ) );

		}

		if ( extension.clearcoatRoughnessFactor !== undefined ) {

			materialParams.clearcoatRoughness = extension.clearcoatRoughnessFactor;

		}

		if ( extension.clearcoatRoughnessTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'clearcoatRoughnessMap', extension.clearcoatRoughnessTexture ) );

		}

		if ( extension.clearcoatNormalTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'clearcoatNormalMap', extension.clearcoatNormalTexture ) );

			if ( extension.clearcoatNormalTexture.scale !== undefined ) {

				const scale = extension.clearcoatNormalTexture.scale;

				materialParams.clearcoatNormalScale = new Vector2( scale, scale );

			}

		}

		return Promise.all( pending );

	}

}

/**
 * Materials dispersion Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_dispersion
 */
class GLTFMaterialsDispersionExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_DISPERSION;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const extension = materialDef.extensions[ this.name ];

		materialParams.dispersion = extension.dispersion !== undefined ? extension.dispersion : 0;

		return Promise.resolve();

	}

}

/**
 * Iridescence Materials Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_iridescence
 */
class GLTFMaterialsIridescenceExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_IRIDESCENCE;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		if ( extension.iridescenceFactor !== undefined ) {

			materialParams.iridescence = extension.iridescenceFactor;

		}

		if ( extension.iridescenceTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'iridescenceMap', extension.iridescenceTexture ) );

		}

		if ( extension.iridescenceIor !== undefined ) {

			materialParams.iridescenceIOR = extension.iridescenceIor;

		}

		if ( materialParams.iridescenceThicknessRange === undefined ) {

			materialParams.iridescenceThicknessRange = [ 100, 400 ];

		}

		if ( extension.iridescenceThicknessMinimum !== undefined ) {

			materialParams.iridescenceThicknessRange[ 0 ] = extension.iridescenceThicknessMinimum;

		}

		if ( extension.iridescenceThicknessMaximum !== undefined ) {

			materialParams.iridescenceThicknessRange[ 1 ] = extension.iridescenceThicknessMaximum;

		}

		if ( extension.iridescenceThicknessTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'iridescenceThicknessMap', extension.iridescenceThicknessTexture ) );

		}

		return Promise.all( pending );

	}

}

/**
 * Sheen Materials Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_sheen
 */
class GLTFMaterialsSheenExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_SHEEN;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		materialParams.sheenColor = new Color( 0, 0, 0 );
		materialParams.sheenRoughness = 0;
		materialParams.sheen = 1;

		const extension = materialDef.extensions[ this.name ];

		if ( extension.sheenColorFactor !== undefined ) {

			const colorFactor = extension.sheenColorFactor;
			materialParams.sheenColor.setRGB( colorFactor[ 0 ], colorFactor[ 1 ], colorFactor[ 2 ], LinearSRGBColorSpace );

		}

		if ( extension.sheenRoughnessFactor !== undefined ) {

			materialParams.sheenRoughness = extension.sheenRoughnessFactor;

		}

		if ( extension.sheenColorTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'sheenColorMap', extension.sheenColorTexture, SRGBColorSpace ) );

		}

		if ( extension.sheenRoughnessTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'sheenRoughnessMap', extension.sheenRoughnessTexture ) );

		}

		return Promise.all( pending );

	}

}

/**
 * Transmission Materials Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_transmission
 * Draft: https://github.com/KhronosGroup/glTF/pull/1698
 */
class GLTFMaterialsTransmissionExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_TRANSMISSION;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		if ( extension.transmissionFactor !== undefined ) {

			materialParams.transmission = extension.transmissionFactor;

		}

		if ( extension.transmissionTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'transmissionMap', extension.transmissionTexture ) );

		}

		return Promise.all( pending );

	}

}

/**
 * Materials Volume Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_volume
 */
class GLTFMaterialsVolumeExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_VOLUME;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		materialParams.thickness = extension.thicknessFactor !== undefined ? extension.thicknessFactor : 0;

		if ( extension.thicknessTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'thicknessMap', extension.thicknessTexture ) );

		}

		materialParams.attenuationDistance = extension.attenuationDistance || Infinity;

		const colorArray = extension.attenuationColor || [ 1, 1, 1 ];
		materialParams.attenuationColor = new Color().setRGB( colorArray[ 0 ], colorArray[ 1 ], colorArray[ 2 ], LinearSRGBColorSpace );

		return Promise.all( pending );

	}

}

/**
 * Materials ior Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_ior
 */
class GLTFMaterialsIorExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_IOR;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const extension = materialDef.extensions[ this.name ];

		materialParams.ior = extension.ior !== undefined ? extension.ior : 1.5;

		return Promise.resolve();

	}

}

/**
 * Materials specular Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_specular
 */
class GLTFMaterialsSpecularExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_SPECULAR;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		materialParams.specularIntensity = extension.specularFactor !== undefined ? extension.specularFactor : 1.0;

		if ( extension.specularTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'specularIntensityMap', extension.specularTexture ) );

		}

		const colorArray = extension.specularColorFactor || [ 1, 1, 1 ];
		materialParams.specularColor = new Color().setRGB( colorArray[ 0 ], colorArray[ 1 ], colorArray[ 2 ], LinearSRGBColorSpace );

		if ( extension.specularColorTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'specularColorMap', extension.specularColorTexture, SRGBColorSpace ) );

		}

		return Promise.all( pending );

	}

}


/**
 * Materials bump Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/EXT_materials_bump
 */
class GLTFMaterialsBumpExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.EXT_MATERIALS_BUMP;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		materialParams.bumpScale = extension.bumpFactor !== undefined ? extension.bumpFactor : 1.0;

		if ( extension.bumpTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'bumpMap', extension.bumpTexture ) );

		}

		return Promise.all( pending );

	}

}

/**
 * Materials anisotropy Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_anisotropy
 */
class GLTFMaterialsAnisotropyExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_MATERIALS_ANISOTROPY;

	}

	getMaterialType( materialIndex ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;

		return MeshPhysicalMaterial;

	}

	extendMaterialParams( materialIndex, materialParams ) {

		const parser = this.parser;
		const materialDef = parser.json.materials[ materialIndex ];

		if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

			return Promise.resolve();

		}

		const pending = [];

		const extension = materialDef.extensions[ this.name ];

		if ( extension.anisotropyStrength !== undefined ) {

			materialParams.anisotropy = extension.anisotropyStrength;

		}

		if ( extension.anisotropyRotation !== undefined ) {

			materialParams.anisotropyRotation = extension.anisotropyRotation;

		}

		if ( extension.anisotropyTexture !== undefined ) {

			pending.push( parser.assignTexture( materialParams, 'anisotropyMap', extension.anisotropyTexture ) );

		}

		return Promise.all( pending );

	}

}

/**
 * BasisU Texture Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_texture_basisu
 */
class GLTFTextureBasisUExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.KHR_TEXTURE_BASISU;

	}

	loadTexture( textureIndex ) {

		const parser = this.parser;
		const json = parser.json;

		const textureDef = json.textures[ textureIndex ];

		if ( ! textureDef.extensions || ! textureDef.extensions[ this.name ] ) {

			return null;

		}

		const extension = textureDef.extensions[ this.name ];
		const loader = parser.options.ktx2Loader;

		if ( ! loader ) {

			if ( json.extensionsRequired && json.extensionsRequired.indexOf( this.name ) >= 0 ) {

				throw new Error( 'THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures' );

			} else {

				// Assumes that the extension is optional and that a fallback texture is present
				return null;

			}

		}

		return parser.loadTextureImage( textureIndex, extension.source, loader );

	}

}

/**
 * WebP Texture Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_texture_webp
 */
class GLTFTextureWebPExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.EXT_TEXTURE_WEBP;
		this.isSupported = null;

	}

	loadTexture( textureIndex ) {

		const name = this.name;
		const parser = this.parser;
		const json = parser.json;

		const textureDef = json.textures[ textureIndex ];

		if ( ! textureDef.extensions || ! textureDef.extensions[ name ] ) {

			return null;

		}

		const extension = textureDef.extensions[ name ];
		const source = json.images[ extension.source ];

		let loader = parser.textureLoader;
		if ( source.uri ) {

			const handler = parser.options.manager.getHandler( source.uri );
			if ( handler !== null ) loader = handler;

		}

		return this.detectSupport().then( function ( isSupported ) {

			if ( isSupported ) return parser.loadTextureImage( textureIndex, extension.source, loader );

			if ( json.extensionsRequired && json.extensionsRequired.indexOf( name ) >= 0 ) {

				throw new Error( 'THREE.GLTFLoader: WebP required by asset but unsupported.' );

			}

			// Fall back to PNG or JPEG.
			return parser.loadTexture( textureIndex );

		} );

	}

	detectSupport() {

		if ( ! this.isSupported ) {

			this.isSupported = new Promise( function ( resolve ) {

				const image = new Image();

				// Lossy test image. Support for lossy images doesn't guarantee support for all
				// WebP images, unfortunately.
				image.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

				image.onload = image.onerror = function () {

					resolve( image.height === 1 );

				};

			} );

		}

		return this.isSupported;

	}

}

/**
 * AVIF Texture Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_texture_avif
 */
class GLTFTextureAVIFExtension {

	constructor( parser ) {

		this.parser = parser;
		this.name = EXTENSIONS.EXT_TEXTURE_AVIF;
		this.isSupported = null;

	}

	loadTexture( textureIndex ) {

		const name = this.name;
		const parser = this.parser;
		const json = parser.json;

		const textureDef = json.textures[ textureIndex ];

		if ( ! textureDef.extensions || ! textureDef.extensions[ name ] ) {

			return null;

		}

		const extension = textureDef.extensions[ name ];
		const source = json.images[ extension.source ];

		let loader = parser.textureLoader;
		if ( source.uri ) {

			const handler = parser.options.manager.getHandler( source.uri );
			if ( handler !== null ) loader = handler;

		}

		return this.detectSupport().then( function ( isSupported ) {

			if ( isSupported ) return parser.loadTextureImage( textureIndex, extension.source, loader );

			if ( json.extensionsRequired && json.extensionsRequired.indexOf( name ) >= 0 ) {

				throw new Error( 'THREE.GLTFLoader: AVIF required by asset but unsupported.' );

			}

			// Fall back to PNG or JPEG.
			return parser.loadTexture( textureIndex );

		} );

	}

	detectSupport() {

		if ( ! this.isSupported ) {

			this.isSupported = new Promise( function ( resolve ) {

				const image = new Image();

				// Lossy test image.
				image.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAABcAAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=';
				image.onload = image.onerror = function () {

					resolve( image.height === 1 );

				};

			} );

		}

		return this.isSupported;

	}

}

/**
 * meshopt BufferView Compression Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_meshopt_compression
 */
class GLTFMeshoptCompression {

	constructor( parser ) {

		this.name = EXTENSIONS.EXT_MESHOPT_COMPRESSION;
		this.parser = parser;

	}

	loadBufferView( index ) {

		const json = this.parser.json;
		const bufferView = json.bufferViews[ index ];

		if ( bufferView.extensions && bufferView.extensions[ this.name ] ) {

			const extensionDef = bufferView.extensions[ this.name ];

			const buffer = this.parser.getDependency( 'buffer', extensionDef.buffer );
			const decoder = this.parser.options.meshoptDecoder;

			if ( ! decoder || ! decoder.supported ) {

				if ( json.extensionsRequired && json.extensionsRequired.indexOf( this.name ) >= 0 ) {

					throw new Error( 'THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files' );

				} else {

					// Assumes that the extension is optional and that fallback buffer data is present
					return null;

				}

			}

			return buffer.then( function ( res ) {

				const byteOffset = extensionDef.byteOffset || 0;
				const byteLength = extensionDef.byteLength || 0;

				const count = extensionDef.count;
				const stride = extensionDef.byteStride;

				const source = new Uint8Array( res, byteOffset, byteLength );

				if ( decoder.decodeGltfBufferAsync ) {

					return decoder.decodeGltfBufferAsync( count, stride, source, extensionDef.mode, extensionDef.filter ).then( function ( res ) {

						return res.buffer;

					} );

				} else {

					// Support for MeshoptDecoder 0.18 or earlier, without decodeGltfBufferAsync
					return decoder.ready.then( function () {

						const result = new ArrayBuffer( count * stride );
						decoder.decodeGltfBuffer( new Uint8Array( result ), count, stride, source, extensionDef.mode, extensionDef.filter );
						return result;

					} );

				}

			} );

		} else {

			return null;

		}

	}

}

/**
 * GPU Instancing Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_mesh_gpu_instancing
 *
 */
class GLTFMeshGpuInstancing {

	constructor( parser ) {

		this.name = EXTENSIONS.EXT_MESH_GPU_INSTANCING;
		this.parser = parser;

	}

	createNodeMesh( nodeIndex ) {

		const json = this.parser.json;
		const nodeDef = json.nodes[ nodeIndex ];

		if ( ! nodeDef.extensions || ! nodeDef.extensions[ this.name ] ||
			nodeDef.mesh === undefined ) {

			return null;

		}

		const meshDef = json.meshes[ nodeDef.mesh ];

		// No Points or Lines + Instancing support yet

		for ( const primitive of meshDef.primitives ) {

			if ( primitive.mode !== WEBGL_CONSTANTS.TRIANGLES &&
				 primitive.mode !== WEBGL_CONSTANTS.TRIANGLE_STRIP &&
				 primitive.mode !== WEBGL_CONSTANTS.TRIANGLE_FAN &&
				 primitive.mode !== undefined ) {

				return null;

			}

		}

		const extensionDef = nodeDef.extensions[ this.name ];
		const attributesDef = extensionDef.attributes;

		// @TODO: Can we support InstancedMesh + SkinnedMesh?

		const pending = [];
		const attributes = {};

		for ( const key in attributesDef ) {

			pending.push( this.parser.getDependency( 'accessor', attributesDef[ key ] ).then( accessor => {

				attributes[ key ] = accessor;
				return attributes[ key ];

			} ) );

		}

		if ( pending.length < 1 ) {

			return null;

		}

		pending.push( this.parser.createNodeMesh( nodeIndex ) );

		return Promise.all( pending ).then( results => {

			const nodeObject = results.pop();
			const meshes = nodeObject.isGroup ? nodeObject.children : [ nodeObject ];
			const count = results[ 0 ].count; // All attribute counts should be same
			const instancedMeshes = [];

			for ( const mesh of meshes ) {

				// Temporal variables
				const m = new Matrix4();
				const p = new Vector3();
				const q = new Quaternion();
				const s = new Vector3( 1, 1, 1 );

				const instancedMesh = new InstancedMesh( mesh.geometry, mesh.material, count );

				for ( let i = 0; i < count; i ++ ) {

					if ( attributes.TRANSLATION ) {

						p.fromBufferAttribute( attributes.TRANSLATION, i );

					}

					if ( attributes.ROTATION ) {

						q.fromBufferAttribute( attributes.ROTATION, i );

					}

					if ( attributes.SCALE ) {

						s.fromBufferAttribute( attributes.SCALE, i );

					}

					instancedMesh.setMatrixAt( i, m.compose( p, q, s ) );

				}

				// Add instance attributes to the geometry, excluding TRS.
				for ( const attributeName in attributes ) {

					if ( attributeName === '_COLOR_0' ) {

						const attr = attributes[ attributeName ];
						instancedMesh.instanceColor = new InstancedBufferAttribute( attr.array, attr.itemSize, attr.normalized );

					} else if ( attributeName !== 'TRANSLATION' &&
						 attributeName !== 'ROTATION' &&
						 attributeName !== 'SCALE' ) {

						mesh.geometry.setAttribute( attributeName, attributes[ attributeName ] );

					}

				}

				// Just in case
				Object3D.prototype.copy.call( instancedMesh, mesh );

				this.parser.assignFinalMaterial( instancedMesh );

				instancedMeshes.push( instancedMesh );

			}

			if ( nodeObject.isGroup ) {

				nodeObject.clear();

				nodeObject.add( ... instancedMeshes );

				return nodeObject;

			}

			return instancedMeshes[ 0 ];

		} );

	}

}

/* BINARY EXTENSION */
const BINARY_EXTENSION_HEADER_MAGIC = 'glTF';
const BINARY_EXTENSION_HEADER_LENGTH = 12;
const BINARY_EXTENSION_CHUNK_TYPES = { JSON: 0x4E4F534A, BIN: 0x004E4942 };

class GLTFBinaryExtension {

	constructor( data ) {

		this.name = EXTENSIONS.KHR_BINARY_GLTF;
		this.content = null;
		this.body = null;

		const headerView = new DataView( data, 0, BINARY_EXTENSION_HEADER_LENGTH );
		const textDecoder = new TextDecoder();

		this.header = {
			magic: textDecoder.decode( new Uint8Array( data.slice( 0, 4 ) ) ),
			version: headerView.getUint32( 4, true ),
			length: headerView.getUint32( 8, true )
		};

		if ( this.header.magic !== BINARY_EXTENSION_HEADER_MAGIC ) {

			throw new Error( 'THREE.GLTFLoader: Unsupported glTF-Binary header.' );

		} else if ( this.header.version < 2.0 ) {

			throw new Error( 'THREE.GLTFLoader: Legacy binary file detected.' );

		}

		const chunkContentsLength = this.header.length - BINARY_EXTENSION_HEADER_LENGTH;
		const chunkView = new DataView( data, BINARY_EXTENSION_HEADER_LENGTH );
		let chunkIndex = 0;

		while ( chunkIndex < chunkContentsLength ) {

			const chunkLength = chunkView.getUint32( chunkIndex, true );
			chunkIndex += 4;

			const chunkType = chunkView.getUint32( chunkIndex, true );
			chunkIndex += 4;

			if ( chunkType === BINARY_EXTENSION_CHUNK_TYPES.JSON ) {

				const contentArray = new Uint8Array( data, BINARY_EXTENSION_HEADER_LENGTH + chunkIndex, chunkLength );
				this.content = textDecoder.decode( contentArray );

			} else if ( chunkType === BINARY_EXTENSION_CHUNK_TYPES.BIN ) {

				const byteOffset = BINARY_EXTENSION_HEADER_LENGTH + chunkIndex;
				this.body = data.slice( byteOffset, byteOffset + chunkLength );

			}

			// Clients must ignore chunks with unknown types.

			chunkIndex += chunkLength;

		}

		if ( this.content === null ) {

			throw new Error( 'THREE.GLTFLoader: JSON content not found.' );

		}

	}

}

/**
 * DRACO Mesh Compression Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_draco_mesh_compression
 */
class GLTFDracoMeshCompressionExtension {

	constructor( json, dracoLoader ) {

		if ( ! dracoLoader ) {

			throw new Error( 'THREE.GLTFLoader: No DRACOLoader instance provided.' );

		}

		this.name = EXTENSIONS.KHR_DRACO_MESH_COMPRESSION;
		this.json = json;
		this.dracoLoader = dracoLoader;
		this.dracoLoader.preload();

	}

	decodePrimitive( primitive, parser ) {

		const json = this.json;
		const dracoLoader = this.dracoLoader;
		const bufferViewIndex = primitive.extensions[ this.name ].bufferView;
		const gltfAttributeMap = primitive.extensions[ this.name ].attributes;
		const threeAttributeMap = {};
		const attributeNormalizedMap = {};
		const attributeTypeMap = {};

		for ( const attributeName in gltfAttributeMap ) {

			const threeAttributeName = ATTRIBUTES[ attributeName ] || attributeName.toLowerCase();

			threeAttributeMap[ threeAttributeName ] = gltfAttributeMap[ attributeName ];

		}

		for ( const attributeName in primitive.attributes ) {

			const threeAttributeName = ATTRIBUTES[ attributeName ] || attributeName.toLowerCase();

			if ( gltfAttributeMap[ attributeName ] !== undefined ) {

				const accessorDef = json.accessors[ primitive.attributes[ attributeName ] ];
				const componentType = WEBGL_COMPONENT_TYPES[ accessorDef.componentType ];

				attributeTypeMap[ threeAttributeName ] = componentType.name;
				attributeNormalizedMap[ threeAttributeName ] = accessorDef.normalized === true;

			}

		}

		return parser.getDependency( 'bufferView', bufferViewIndex ).then( function ( bufferView ) {

			return new Promise( function ( resolve, reject ) {

				dracoLoader.decodeDracoFile( bufferView, function ( geometry ) {

					for ( const attributeName in geometry.attributes ) {

						const attribute = geometry.attributes[ attributeName ];
						const normalized = attributeNormalizedMap[ attributeName ];

						if ( normalized !== undefined ) attribute.normalized = normalized;

					}

					resolve( geometry );

				}, threeAttributeMap, attributeTypeMap, LinearSRGBColorSpace, reject );

			} );

		} );

	}

}

/**
 * Texture Transform Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_texture_transform
 */
class GLTFTextureTransformExtension {

	constructor() {

		this.name = EXTENSIONS.KHR_TEXTURE_TRANSFORM;

	}

	extendTexture( texture, transform ) {

		if ( ( transform.texCoord === undefined || transform.texCoord === texture.channel )
			&& transform.offset === undefined
			&& transform.rotation === undefined
			&& transform.scale === undefined ) {

			// See https://github.com/mrdoob/three.js/issues/21819.
			return texture;

		}

		texture = texture.clone();

		if ( transform.texCoord !== undefined ) {

			texture.channel = transform.texCoord;

		}

		if ( transform.offset !== undefined ) {

			texture.offset.fromArray( transform.offset );

		}

		if ( transform.rotation !== undefined ) {

			texture.rotation = transform.rotation;

		}

		if ( transform.scale !== undefined ) {

			texture.repeat.fromArray( transform.scale );

		}

		texture.needsUpdate = true;

		return texture;

	}

}

/**
 * Mesh Quantization Extension
 *
 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_mesh_quantization
 */
class GLTFMeshQuantizationExtension {

	constructor() {

		this.name = EXTENSIONS.KHR_MESH_QUANTIZATION;

	}

}

/*********************************/
/********** INTERPOLATION ********/
/*********************************/

// Spline Interpolation
// Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#appendix-c-spline-interpolation
class GLTFCubicSplineInterpolant extends Interpolant {

	constructor( parameterPositions, sampleValues, sampleSize, resultBuffer ) {

		super( parameterPositions, sampleValues, sampleSize, resultBuffer );

	}

	copySampleValue_( index ) {

		// Copies a sample value to the result buffer. See description of glTF
		// CUBICSPLINE values layout in interpolate_() function below.

		const result = this.resultBuffer,
			values = this.sampleValues,
			valueSize = this.valueSize,
			offset = index * valueSize * 3 + valueSize;

		for ( let i = 0; i !== valueSize; i ++ ) {

			result[ i ] = values[ offset + i ];

		}

		return result;

	}

	interpolate_( i1, t0, t, t1 ) {

		const result = this.resultBuffer;
		const values = this.sampleValues;
		const stride = this.valueSize;

		const stride2 = stride * 2;
		const stride3 = stride * 3;

		const td = t1 - t0;

		const p = ( t - t0 ) / td;
		const pp = p * p;
		const ppp = pp * p;

		const offset1 = i1 * stride3;
		const offset0 = offset1 - stride3;

		const s2 = - 2 * ppp + 3 * pp;
		const s3 = ppp - pp;
		const s0 = 1 - s2;
		const s1 = s3 - pp + p;

		// Layout of keyframe output values for CUBICSPLINE animations:
		//   [ inTangent_1, splineVertex_1, outTangent_1, inTangent_2, splineVertex_2, ... ]
		for ( let i = 0; i !== stride; i ++ ) {

			const p0 = values[ offset0 + i + stride ]; // splineVertex_k
			const m0 = values[ offset0 + i + stride2 ] * td; // outTangent_k * (t_k+1 - t_k)
			const p1 = values[ offset1 + i + stride ]; // splineVertex_k+1
			const m1 = values[ offset1 + i ] * td; // inTangent_k+1 * (t_k+1 - t_k)

			result[ i ] = s0 * p0 + s1 * m0 + s2 * p1 + s3 * m1;

		}

		return result;

	}

}

const _q = new Quaternion();

class GLTFCubicSplineQuaternionInterpolant extends GLTFCubicSplineInterpolant {

	interpolate_( i1, t0, t, t1 ) {

		const result = super.interpolate_( i1, t0, t, t1 );

		_q.fromArray( result ).normalize().toArray( result );

		return result;

	}

}


/*********************************/
/********** INTERNALS ************/
/*********************************/

/* CONSTANTS */

const WEBGL_CONSTANTS = {
	FLOAT: 5126,
	//FLOAT_MAT2: 35674,
	FLOAT_MAT3: 35675,
	FLOAT_MAT4: 35676,
	FLOAT_VEC2: 35664,
	FLOAT_VEC3: 35665,
	FLOAT_VEC4: 35666,
	LINEAR: 9729,
	REPEAT: 10497,
	SAMPLER_2D: 35678,
	POINTS: 0,
	LINES: 1,
	LINE_LOOP: 2,
	LINE_STRIP: 3,
	TRIANGLES: 4,
	TRIANGLE_STRIP: 5,
	TRIANGLE_FAN: 6,
	UNSIGNED_BYTE: 5121,
	UNSIGNED_SHORT: 5123
};

const WEBGL_COMPONENT_TYPES = {
	5120: Int8Array,
	5121: Uint8Array,
	5122: Int16Array,
	5123: Uint16Array,
	5125: Uint32Array,
	5126: Float32Array
};

const WEBGL_FILTERS = {
	9728: NearestFilter,
	9729: LinearFilter,
	9984: NearestMipmapNearestFilter,
	9985: LinearMipmapNearestFilter,
	9986: NearestMipmapLinearFilter,
	9987: LinearMipmapLinearFilter
};

const WEBGL_WRAPPINGS = {
	33071: ClampToEdgeWrapping,
	33648: MirroredRepeatWrapping,
	10497: RepeatWrapping
};

const WEBGL_TYPE_SIZES = {
	'SCALAR': 1,
	'VEC2': 2,
	'VEC3': 3,
	'VEC4': 4,
	'MAT2': 4,
	'MAT3': 9,
	'MAT4': 16
};

const ATTRIBUTES = {
	POSITION: 'position',
	NORMAL: 'normal',
	TANGENT: 'tangent',
	TEXCOORD_0: 'uv',
	TEXCOORD_1: 'uv1',
	TEXCOORD_2: 'uv2',
	TEXCOORD_3: 'uv3',
	COLOR_0: 'color',
	WEIGHTS_0: 'skinWeight',
	JOINTS_0: 'skinIndex',
};

const PATH_PROPERTIES = {
	scale: 'scale',
	translation: 'position',
	rotation: 'quaternion',
	weights: 'morphTargetInfluences'
};

const INTERPOLATION = {
	CUBICSPLINE: undefined, // We use a custom interpolant (GLTFCubicSplineInterpolation) for CUBICSPLINE tracks. Each
		                        // keyframe track will be initialized with a default interpolation type, then modified.
	LINEAR: InterpolateLinear,
	STEP: InterpolateDiscrete
};

const ALPHA_MODES = {
	OPAQUE: 'OPAQUE',
	MASK: 'MASK',
	BLEND: 'BLEND'
};

/**
 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#default-material
 */
function createDefaultMaterial( cache ) {

	if ( cache[ 'DefaultMaterial' ] === undefined ) {

		cache[ 'DefaultMaterial' ] = new MeshStandardMaterial( {
			color: 0xFFFFFF,
			emissive: 0x000000,
			metalness: 1,
			roughness: 1,
			transparent: false,
			depthTest: true,
			side: FrontSide
		} );

	}

	return cache[ 'DefaultMaterial' ];

}

function addUnknownExtensionsToUserData( knownExtensions, object, objectDef ) {

	// Add unknown glTF extensions to an object's userData.

	for ( const name in objectDef.extensions ) {

		if ( knownExtensions[ name ] === undefined ) {

			object.userData.gltfExtensions = object.userData.gltfExtensions || {};
			object.userData.gltfExtensions[ name ] = objectDef.extensions[ name ];

		}

	}

}

/**
 * @param {Object3D|Material|BufferGeometry} object
 * @param {GLTF.definition} gltfDef
 */
function assignExtrasToUserData( object, gltfDef ) {

	if ( gltfDef.extras !== undefined ) {

		if ( typeof gltfDef.extras === 'object' ) {

			Object.assign( object.userData, gltfDef.extras );

		} else {

			console.warn( 'THREE.GLTFLoader: Ignoring primitive type .extras, ' + gltfDef.extras );

		}

	}

}

/**
 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#morph-targets
 *
 * @param {BufferGeometry} geometry
 * @param {Array<GLTF.Target>} targets
 * @param {GLTFParser} parser
 * @return {Promise<BufferGeometry>}
 */
function addMorphTargets( geometry, targets, parser ) {

	let hasMorphPosition = false;
	let hasMorphNormal = false;
	let hasMorphColor = false;

	for ( let i = 0, il = targets.length; i < il; i ++ ) {

		const target = targets[ i ];

		if ( target.POSITION !== undefined ) hasMorphPosition = true;
		if ( target.NORMAL !== undefined ) hasMorphNormal = true;
		if ( target.COLOR_0 !== undefined ) hasMorphColor = true;

		if ( hasMorphPosition && hasMorphNormal && hasMorphColor ) break;

	}

	if ( ! hasMorphPosition && ! hasMorphNormal && ! hasMorphColor ) return Promise.resolve( geometry );

	const pendingPositionAccessors = [];
	const pendingNormalAccessors = [];
	const pendingColorAccessors = [];

	for ( let i = 0, il = targets.length; i < il; i ++ ) {

		const target = targets[ i ];

		if ( hasMorphPosition ) {

			const pendingAccessor = target.POSITION !== undefined
				? parser.getDependency( 'accessor', target.POSITION )
				: geometry.attributes.position;

			pendingPositionAccessors.push( pendingAccessor );

		}

		if ( hasMorphNormal ) {

			const pendingAccessor = target.NORMAL !== undefined
				? parser.getDependency( 'accessor', target.NORMAL )
				: geometry.attributes.normal;

			pendingNormalAccessors.push( pendingAccessor );

		}

		if ( hasMorphColor ) {

			const pendingAccessor = target.COLOR_0 !== undefined
				? parser.getDependency( 'accessor', target.COLOR_0 )
				: geometry.attributes.color;

			pendingColorAccessors.push( pendingAccessor );

		}

	}

	return Promise.all( [
		Promise.all( pendingPositionAccessors ),
		Promise.all( pendingNormalAccessors ),
		Promise.all( pendingColorAccessors )
	] ).then( function ( accessors ) {

		const morphPositions = accessors[ 0 ];
		const morphNormals = accessors[ 1 ];
		const morphColors = accessors[ 2 ];

		if ( hasMorphPosition ) geometry.morphAttributes.position = morphPositions;
		if ( hasMorphNormal ) geometry.morphAttributes.normal = morphNormals;
		if ( hasMorphColor ) geometry.morphAttributes.color = morphColors;
		geometry.morphTargetsRelative = true;

		return geometry;

	} );

}

/**
 * @param {Mesh} mesh
 * @param {GLTF.Mesh} meshDef
 */
function updateMorphTargets( mesh, meshDef ) {

	mesh.updateMorphTargets();

	if ( meshDef.weights !== undefined ) {

		for ( let i = 0, il = meshDef.weights.length; i < il; i ++ ) {

			mesh.morphTargetInfluences[ i ] = meshDef.weights[ i ];

		}

	}

	// .extras has user-defined data, so check that .extras.targetNames is an array.
	if ( meshDef.extras && Array.isArray( meshDef.extras.targetNames ) ) {

		const targetNames = meshDef.extras.targetNames;

		if ( mesh.morphTargetInfluences.length === targetNames.length ) {

			mesh.morphTargetDictionary = {};

			for ( let i = 0, il = targetNames.length; i < il; i ++ ) {

				mesh.morphTargetDictionary[ targetNames[ i ] ] = i;

			}

		} else {

			console.warn( 'THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.' );

		}

	}

}

function createPrimitiveKey( primitiveDef ) {

	let geometryKey;

	const dracoExtension = primitiveDef.extensions && primitiveDef.extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ];

	if ( dracoExtension ) {

		geometryKey = 'draco:' + dracoExtension.bufferView
				+ ':' + dracoExtension.indices
				+ ':' + createAttributesKey( dracoExtension.attributes );

	} else {

		geometryKey = primitiveDef.indices + ':' + createAttributesKey( primitiveDef.attributes ) + ':' + primitiveDef.mode;

	}

	if ( primitiveDef.targets !== undefined ) {

		for ( let i = 0, il = primitiveDef.targets.length; i < il; i ++ ) {

			geometryKey += ':' + createAttributesKey( primitiveDef.targets[ i ] );

		}

	}

	return geometryKey;

}

function createAttributesKey( attributes ) {

	let attributesKey = '';

	const keys = Object.keys( attributes ).sort();

	for ( let i = 0, il = keys.length; i < il; i ++ ) {

		attributesKey += keys[ i ] + ':' + attributes[ keys[ i ] ] + ';';

	}

	return attributesKey;

}

function getNormalizedComponentScale( constructor ) {

	// Reference:
	// https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_mesh_quantization#encoding-quantized-data

	switch ( constructor ) {

		case Int8Array:
			return 1 / 127;

		case Uint8Array:
			return 1 / 255;

		case Int16Array:
			return 1 / 32767;

		case Uint16Array:
			return 1 / 65535;

		default:
			throw new Error( 'THREE.GLTFLoader: Unsupported normalized accessor component type.' );

	}

}

function getImageURIMimeType( uri ) {

	if ( uri.search( /\.jpe?g($|\?)/i ) > 0 || uri.search( /^data\:image\/jpeg/ ) === 0 ) return 'image/jpeg';
	if ( uri.search( /\.webp($|\?)/i ) > 0 || uri.search( /^data\:image\/webp/ ) === 0 ) return 'image/webp';
	if ( uri.search( /\.ktx2($|\?)/i ) > 0 || uri.search( /^data\:image\/ktx2/ ) === 0 ) return 'image/ktx2';

	return 'image/png';

}

const _identityMatrix = new Matrix4();

/* GLTF PARSER */

class GLTFParser {

	constructor( json = {}, options = {} ) {

		this.json = json;
		this.extensions = {};
		this.plugins = {};
		this.options = options;

		// loader object cache
		this.cache = new GLTFRegistry();

		// associations between Three.js objects and glTF elements
		this.associations = new Map();

		// BufferGeometry caching
		this.primitiveCache = {};

		// Node cache
		this.nodeCache = {};

		// Object3D instance caches
		this.meshCache = { refs: {}, uses: {} };
		this.cameraCache = { refs: {}, uses: {} };
		this.lightCache = { refs: {}, uses: {} };

		this.sourceCache = {};
		this.textureCache = {};

		// Track node names, to ensure no duplicates
		this.nodeNamesUsed = {};

		// Use an ImageBitmapLoader if imageBitmaps are supported. Moves much of the
		// expensive work of uploading a texture to the GPU off the main thread.

		let isSafari = false;
		let safariVersion = - 1;
		let isFirefox = false;
		let firefoxVersion = - 1;

		if ( typeof navigator !== 'undefined' ) {

			const userAgent = navigator.userAgent;

			isSafari = /^((?!chrome|android).)*safari/i.test( userAgent ) === true;
			const safariMatch = userAgent.match( /Version\/(\d+)/ );
			safariVersion = isSafari && safariMatch ? parseInt( safariMatch[ 1 ], 10 ) : - 1;

			isFirefox = userAgent.indexOf( 'Firefox' ) > - 1;
			firefoxVersion = isFirefox ? userAgent.match( /Firefox\/([0-9]+)\./ )[ 1 ] : - 1;

		}

		if ( typeof createImageBitmap === 'undefined' || ( isSafari && safariVersion < 17 ) || ( isFirefox && firefoxVersion < 98 ) ) {

			this.textureLoader = new TextureLoader( this.options.manager );

		} else {

			this.textureLoader = new ImageBitmapLoader( this.options.manager );

		}

		this.textureLoader.setCrossOrigin( this.options.crossOrigin );
		this.textureLoader.setRequestHeader( this.options.requestHeader );

		this.fileLoader = new FileLoader( this.options.manager );
		this.fileLoader.setResponseType( 'arraybuffer' );

		if ( this.options.crossOrigin === 'use-credentials' ) {

			this.fileLoader.setWithCredentials( true );

		}

	}

	setExtensions( extensions ) {

		this.extensions = extensions;

	}

	setPlugins( plugins ) {

		this.plugins = plugins;

	}

	parse( onLoad, onError ) {

		const parser = this;
		const json = this.json;
		const extensions = this.extensions;

		// Clear the loader cache
		this.cache.removeAll();
		this.nodeCache = {};

		// Mark the special nodes/meshes in json for efficient parse
		this._invokeAll( function ( ext ) {

			return ext._markDefs && ext._markDefs();

		} );

		Promise.all( this._invokeAll( function ( ext ) {

			return ext.beforeRoot && ext.beforeRoot();

		} ) ).then( function () {

			return Promise.all( [

				parser.getDependencies( 'scene' ),
				parser.getDependencies( 'animation' ),
				parser.getDependencies( 'camera' ),

			] );

		} ).then( function ( dependencies ) {

			const result = {
				scene: dependencies[ 0 ][ json.scene || 0 ],
				scenes: dependencies[ 0 ],
				animations: dependencies[ 1 ],
				cameras: dependencies[ 2 ],
				asset: json.asset,
				parser: parser,
				userData: {}
			};

			addUnknownExtensionsToUserData( extensions, result, json );

			assignExtrasToUserData( result, json );

			return Promise.all( parser._invokeAll( function ( ext ) {

				return ext.afterRoot && ext.afterRoot( result );

			} ) ).then( function () {

				for ( const scene of result.scenes ) {

					scene.updateMatrixWorld();

				}

				onLoad( result );

			} );

		} ).catch( onError );

	}

	/**
	 * Marks the special nodes/meshes in json for efficient parse.
	 */
	_markDefs() {

		const nodeDefs = this.json.nodes || [];
		const skinDefs = this.json.skins || [];
		const meshDefs = this.json.meshes || [];

		// Nothing in the node definition indicates whether it is a Bone or an
		// Object3D. Use the skins' joint references to mark bones.
		for ( let skinIndex = 0, skinLength = skinDefs.length; skinIndex < skinLength; skinIndex ++ ) {

			const joints = skinDefs[ skinIndex ].joints;

			for ( let i = 0, il = joints.length; i < il; i ++ ) {

				nodeDefs[ joints[ i ] ].isBone = true;

			}

		}

		// Iterate over all nodes, marking references to shared resources,
		// as well as skeleton joints.
		for ( let nodeIndex = 0, nodeLength = nodeDefs.length; nodeIndex < nodeLength; nodeIndex ++ ) {

			const nodeDef = nodeDefs[ nodeIndex ];

			if ( nodeDef.mesh !== undefined ) {

				this._addNodeRef( this.meshCache, nodeDef.mesh );

				// Nothing in the mesh definition indicates whether it is
				// a SkinnedMesh or Mesh. Use the node's mesh reference
				// to mark SkinnedMesh if node has skin.
				if ( nodeDef.skin !== undefined ) {

					meshDefs[ nodeDef.mesh ].isSkinnedMesh = true;

				}

			}

			if ( nodeDef.camera !== undefined ) {

				this._addNodeRef( this.cameraCache, nodeDef.camera );

			}

		}

	}

	/**
	 * Counts references to shared node / Object3D resources. These resources
	 * can be reused, or "instantiated", at multiple nodes in the scene
	 * hierarchy. Mesh, Camera, and Light instances are instantiated and must
	 * be marked. Non-scenegraph resources (like Materials, Geometries, and
	 * Textures) can be reused directly and are not marked here.
	 *
	 * Example: CesiumMilkTruck sample model reuses "Wheel" meshes.
	 */
	_addNodeRef( cache, index ) {

		if ( index === undefined ) return;

		if ( cache.refs[ index ] === undefined ) {

			cache.refs[ index ] = cache.uses[ index ] = 0;

		}

		cache.refs[ index ] ++;

	}

	/** Returns a reference to a shared resource, cloning it if necessary. */
	_getNodeRef( cache, index, object ) {

		if ( cache.refs[ index ] <= 1 ) return object;

		const ref = object.clone();

		// Propagates mappings to the cloned object, prevents mappings on the
		// original object from being lost.
		const updateMappings = ( original, clone ) => {

			const mappings = this.associations.get( original );
			if ( mappings != null ) {

				this.associations.set( clone, mappings );

			}

			for ( const [ i, child ] of original.children.entries() ) {

				updateMappings( child, clone.children[ i ] );

			}

		};

		updateMappings( object, ref );

		ref.name += '_instance_' + ( cache.uses[ index ] ++ );

		return ref;

	}

	_invokeOne( func ) {

		const extensions = Object.values( this.plugins );
		extensions.push( this );

		for ( let i = 0; i < extensions.length; i ++ ) {

			const result = func( extensions[ i ] );

			if ( result ) return result;

		}

		return null;

	}

	_invokeAll( func ) {

		const extensions = Object.values( this.plugins );
		extensions.unshift( this );

		const pending = [];

		for ( let i = 0; i < extensions.length; i ++ ) {

			const result = func( extensions[ i ] );

			if ( result ) pending.push( result );

		}

		return pending;

	}

	/**
	 * Requests the specified dependency asynchronously, with caching.
	 * @param {string} type
	 * @param {number} index
	 * @return {Promise<Object3D|Material|THREE.Texture|AnimationClip|ArrayBuffer|Object>}
	 */
	getDependency( type, index ) {

		const cacheKey = type + ':' + index;
		let dependency = this.cache.get( cacheKey );

		if ( ! dependency ) {

			switch ( type ) {

				case 'scene':
					dependency = this.loadScene( index );
					break;

				case 'node':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadNode && ext.loadNode( index );

					} );
					break;

				case 'mesh':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadMesh && ext.loadMesh( index );

					} );
					break;

				case 'accessor':
					dependency = this.loadAccessor( index );
					break;

				case 'bufferView':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadBufferView && ext.loadBufferView( index );

					} );
					break;

				case 'buffer':
					dependency = this.loadBuffer( index );
					break;

				case 'material':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadMaterial && ext.loadMaterial( index );

					} );
					break;

				case 'texture':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadTexture && ext.loadTexture( index );

					} );
					break;

				case 'skin':
					dependency = this.loadSkin( index );
					break;

				case 'animation':
					dependency = this._invokeOne( function ( ext ) {

						return ext.loadAnimation && ext.loadAnimation( index );

					} );
					break;

				case 'camera':
					dependency = this.loadCamera( index );
					break;

				default:
					dependency = this._invokeOne( function ( ext ) {

						return ext != this && ext.getDependency && ext.getDependency( type, index );

					} );

					if ( ! dependency ) {

						throw new Error( 'Unknown type: ' + type );

					}

					break;

			}

			this.cache.add( cacheKey, dependency );

		}

		return dependency;

	}

	/**
	 * Requests all dependencies of the specified type asynchronously, with caching.
	 * @param {string} type
	 * @return {Promise<Array<Object>>}
	 */
	getDependencies( type ) {

		let dependencies = this.cache.get( type );

		if ( ! dependencies ) {

			const parser = this;
			const defs = this.json[ type + ( type === 'mesh' ? 'es' : 's' ) ] || [];

			dependencies = Promise.all( defs.map( function ( def, index ) {

				return parser.getDependency( type, index );

			} ) );

			this.cache.add( type, dependencies );

		}

		return dependencies;

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#buffers-and-buffer-views
	 * @param {number} bufferIndex
	 * @return {Promise<ArrayBuffer>}
	 */
	loadBuffer( bufferIndex ) {

		const bufferDef = this.json.buffers[ bufferIndex ];
		const loader = this.fileLoader;

		if ( bufferDef.type && bufferDef.type !== 'arraybuffer' ) {

			throw new Error( 'THREE.GLTFLoader: ' + bufferDef.type + ' buffer type is not supported.' );

		}

		// If present, GLB container is required to be the first buffer.
		if ( bufferDef.uri === undefined && bufferIndex === 0 ) {

			return Promise.resolve( this.extensions[ EXTENSIONS.KHR_BINARY_GLTF ].body );

		}

		const options = this.options;

		return new Promise( function ( resolve, reject ) {

			loader.load( LoaderUtils.resolveURL( bufferDef.uri, options.path ), resolve, undefined, function () {

				reject( new Error( 'THREE.GLTFLoader: Failed to load buffer "' + bufferDef.uri + '".' ) );

			} );

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#buffers-and-buffer-views
	 * @param {number} bufferViewIndex
	 * @return {Promise<ArrayBuffer>}
	 */
	loadBufferView( bufferViewIndex ) {

		const bufferViewDef = this.json.bufferViews[ bufferViewIndex ];

		return this.getDependency( 'buffer', bufferViewDef.buffer ).then( function ( buffer ) {

			const byteLength = bufferViewDef.byteLength || 0;
			const byteOffset = bufferViewDef.byteOffset || 0;
			return buffer.slice( byteOffset, byteOffset + byteLength );

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#accessors
	 * @param {number} accessorIndex
	 * @return {Promise<BufferAttribute|InterleavedBufferAttribute>}
	 */
	loadAccessor( accessorIndex ) {

		const parser = this;
		const json = this.json;

		const accessorDef = this.json.accessors[ accessorIndex ];

		if ( accessorDef.bufferView === undefined && accessorDef.sparse === undefined ) {

			const itemSize = WEBGL_TYPE_SIZES[ accessorDef.type ];
			const TypedArray = WEBGL_COMPONENT_TYPES[ accessorDef.componentType ];
			const normalized = accessorDef.normalized === true;

			const array = new TypedArray( accessorDef.count * itemSize );
			return Promise.resolve( new BufferAttribute( array, itemSize, normalized ) );

		}

		const pendingBufferViews = [];

		if ( accessorDef.bufferView !== undefined ) {

			pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.bufferView ) );

		} else {

			pendingBufferViews.push( null );

		}

		if ( accessorDef.sparse !== undefined ) {

			pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.sparse.indices.bufferView ) );
			pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.sparse.values.bufferView ) );

		}

		return Promise.all( pendingBufferViews ).then( function ( bufferViews ) {

			const bufferView = bufferViews[ 0 ];

			const itemSize = WEBGL_TYPE_SIZES[ accessorDef.type ];
			const TypedArray = WEBGL_COMPONENT_TYPES[ accessorDef.componentType ];

			// For VEC3: itemSize is 3, elementBytes is 4, itemBytes is 12.
			const elementBytes = TypedArray.BYTES_PER_ELEMENT;
			const itemBytes = elementBytes * itemSize;
			const byteOffset = accessorDef.byteOffset || 0;
			const byteStride = accessorDef.bufferView !== undefined ? json.bufferViews[ accessorDef.bufferView ].byteStride : undefined;
			const normalized = accessorDef.normalized === true;
			let array, bufferAttribute;

			// The buffer is not interleaved if the stride is the item size in bytes.
			if ( byteStride && byteStride !== itemBytes ) {

				// Each "slice" of the buffer, as defined by 'count' elements of 'byteStride' bytes, gets its own InterleavedBuffer
				// This makes sure that IBA.count reflects accessor.count properly
				const ibSlice = Math.floor( byteOffset / byteStride );
				const ibCacheKey = 'InterleavedBuffer:' + accessorDef.bufferView + ':' + accessorDef.componentType + ':' + ibSlice + ':' + accessorDef.count;
				let ib = parser.cache.get( ibCacheKey );

				if ( ! ib ) {

					array = new TypedArray( bufferView, ibSlice * byteStride, accessorDef.count * byteStride / elementBytes );

					// Integer parameters to IB/IBA are in array elements, not bytes.
					ib = new InterleavedBuffer( array, byteStride / elementBytes );

					parser.cache.add( ibCacheKey, ib );

				}

				bufferAttribute = new InterleavedBufferAttribute( ib, itemSize, ( byteOffset % byteStride ) / elementBytes, normalized );

			} else {

				if ( bufferView === null ) {

					array = new TypedArray( accessorDef.count * itemSize );

				} else {

					array = new TypedArray( bufferView, byteOffset, accessorDef.count * itemSize );

				}

				bufferAttribute = new BufferAttribute( array, itemSize, normalized );

			}

			// https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#sparse-accessors
			if ( accessorDef.sparse !== undefined ) {

				const itemSizeIndices = WEBGL_TYPE_SIZES.SCALAR;
				const TypedArrayIndices = WEBGL_COMPONENT_TYPES[ accessorDef.sparse.indices.componentType ];

				const byteOffsetIndices = accessorDef.sparse.indices.byteOffset || 0;
				const byteOffsetValues = accessorDef.sparse.values.byteOffset || 0;

				const sparseIndices = new TypedArrayIndices( bufferViews[ 1 ], byteOffsetIndices, accessorDef.sparse.count * itemSizeIndices );
				const sparseValues = new TypedArray( bufferViews[ 2 ], byteOffsetValues, accessorDef.sparse.count * itemSize );

				if ( bufferView !== null ) {

					// Avoid modifying the original ArrayBuffer, if the bufferView wasn't initialized with zeroes.
					bufferAttribute = new BufferAttribute( bufferAttribute.array.slice(), bufferAttribute.itemSize, bufferAttribute.normalized );

				}

				// Ignore normalized since we copy from sparse
				bufferAttribute.normalized = false;

				for ( let i = 0, il = sparseIndices.length; i < il; i ++ ) {

					const index = sparseIndices[ i ];

					bufferAttribute.setX( index, sparseValues[ i * itemSize ] );
					if ( itemSize >= 2 ) bufferAttribute.setY( index, sparseValues[ i * itemSize + 1 ] );
					if ( itemSize >= 3 ) bufferAttribute.setZ( index, sparseValues[ i * itemSize + 2 ] );
					if ( itemSize >= 4 ) bufferAttribute.setW( index, sparseValues[ i * itemSize + 3 ] );
					if ( itemSize >= 5 ) throw new Error( 'THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.' );

				}

				bufferAttribute.normalized = normalized;

			}

			return bufferAttribute;

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#textures
	 * @param {number} textureIndex
	 * @return {Promise<THREE.Texture|null>}
	 */
	loadTexture( textureIndex ) {

		const json = this.json;
		const options = this.options;
		const textureDef = json.textures[ textureIndex ];
		const sourceIndex = textureDef.source;
		const sourceDef = json.images[ sourceIndex ];

		let loader = this.textureLoader;

		if ( sourceDef.uri ) {

			const handler = options.manager.getHandler( sourceDef.uri );
			if ( handler !== null ) loader = handler;

		}

		return this.loadTextureImage( textureIndex, sourceIndex, loader );

	}

	loadTextureImage( textureIndex, sourceIndex, loader ) {

		const parser = this;
		const json = this.json;

		const textureDef = json.textures[ textureIndex ];
		const sourceDef = json.images[ sourceIndex ];

		const cacheKey = ( sourceDef.uri || sourceDef.bufferView ) + ':' + textureDef.sampler;

		if ( this.textureCache[ cacheKey ] ) {

			// See https://github.com/mrdoob/three.js/issues/21559.
			return this.textureCache[ cacheKey ];

		}

		const promise = this.loadImageSource( sourceIndex, loader ).then( function ( texture ) {

			texture.flipY = false;

			texture.name = textureDef.name || sourceDef.name || '';

			if ( texture.name === '' && typeof sourceDef.uri === 'string' && sourceDef.uri.startsWith( 'data:image/' ) === false ) {

				texture.name = sourceDef.uri;

			}

			const samplers = json.samplers || {};
			const sampler = samplers[ textureDef.sampler ] || {};

			texture.magFilter = WEBGL_FILTERS[ sampler.magFilter ] || LinearFilter;
			texture.minFilter = WEBGL_FILTERS[ sampler.minFilter ] || LinearMipmapLinearFilter;
			texture.wrapS = WEBGL_WRAPPINGS[ sampler.wrapS ] || RepeatWrapping;
			texture.wrapT = WEBGL_WRAPPINGS[ sampler.wrapT ] || RepeatWrapping;
			texture.generateMipmaps = ! texture.isCompressedTexture && texture.minFilter !== NearestFilter && texture.minFilter !== LinearFilter;

			parser.associations.set( texture, { textures: textureIndex } );

			return texture;

		} ).catch( function () {

			return null;

		} );

		this.textureCache[ cacheKey ] = promise;

		return promise;

	}

	loadImageSource( sourceIndex, loader ) {

		const parser = this;
		const json = this.json;
		const options = this.options;

		if ( this.sourceCache[ sourceIndex ] !== undefined ) {

			return this.sourceCache[ sourceIndex ].then( ( texture ) => texture.clone() );

		}

		const sourceDef = json.images[ sourceIndex ];

		const URL = self.URL || self.webkitURL;

		let sourceURI = sourceDef.uri || '';
		let isObjectURL = false;

		if ( sourceDef.bufferView !== undefined ) {

			// Load binary image data from bufferView, if provided.

			sourceURI = parser.getDependency( 'bufferView', sourceDef.bufferView ).then( function ( bufferView ) {

				isObjectURL = true;
				const blob = new Blob( [ bufferView ], { type: sourceDef.mimeType } );
				sourceURI = URL.createObjectURL( blob );
				return sourceURI;

			} );

		} else if ( sourceDef.uri === undefined ) {

			throw new Error( 'THREE.GLTFLoader: Image ' + sourceIndex + ' is missing URI and bufferView' );

		}

		const promise = Promise.resolve( sourceURI ).then( function ( sourceURI ) {

			return new Promise( function ( resolve, reject ) {

				let onLoad = resolve;

				if ( loader.isImageBitmapLoader === true ) {

					onLoad = function ( imageBitmap ) {

						const texture = new Texture( imageBitmap );
						texture.needsUpdate = true;

						resolve( texture );

					};

				}

				loader.load( LoaderUtils.resolveURL( sourceURI, options.path ), onLoad, undefined, reject );

			} );

		} ).then( function ( texture ) {

			// Clean up resources and configure Texture.

			if ( isObjectURL === true ) {

				URL.revokeObjectURL( sourceURI );

			}

			assignExtrasToUserData( texture, sourceDef );

			texture.userData.mimeType = sourceDef.mimeType || getImageURIMimeType( sourceDef.uri );

			return texture;

		} ).catch( function ( error ) {

			console.error( 'THREE.GLTFLoader: Couldn\'t load texture', sourceURI );
			throw error;

		} );

		this.sourceCache[ sourceIndex ] = promise;
		return promise;

	}

	/**
	 * Asynchronously assigns a texture to the given material parameters.
	 * @param {Object} materialParams
	 * @param {string} mapName
	 * @param {Object} mapDef
	 * @return {Promise<Texture>}
	 */
	assignTexture( materialParams, mapName, mapDef, colorSpace ) {

		const parser = this;

		return this.getDependency( 'texture', mapDef.index ).then( function ( texture ) {

			if ( ! texture ) return null;

			if ( mapDef.texCoord !== undefined && mapDef.texCoord > 0 ) {

				texture = texture.clone();
				texture.channel = mapDef.texCoord;

			}

			if ( parser.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ] ) {

				const transform = mapDef.extensions !== undefined ? mapDef.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ] : undefined;

				if ( transform ) {

					const gltfReference = parser.associations.get( texture );
					texture = parser.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ].extendTexture( texture, transform );
					parser.associations.set( texture, gltfReference );

				}

			}

			if ( colorSpace !== undefined ) {

				texture.colorSpace = colorSpace;

			}

			materialParams[ mapName ] = texture;

			return texture;

		} );

	}

	/**
	 * Assigns final material to a Mesh, Line, or Points instance. The instance
	 * already has a material (generated from the glTF material options alone)
	 * but reuse of the same glTF material may require multiple threejs materials
	 * to accommodate different primitive types, defines, etc. New materials will
	 * be created if necessary, and reused from a cache.
	 * @param  {Object3D} mesh Mesh, Line, or Points instance.
	 */
	assignFinalMaterial( mesh ) {

		const geometry = mesh.geometry;
		let material = mesh.material;

		const useDerivativeTangents = geometry.attributes.tangent === undefined;
		const useVertexColors = geometry.attributes.color !== undefined;
		const useFlatShading = geometry.attributes.normal === undefined;

		if ( mesh.isPoints ) {

			const cacheKey = 'PointsMaterial:' + material.uuid;

			let pointsMaterial = this.cache.get( cacheKey );

			if ( ! pointsMaterial ) {

				pointsMaterial = new PointsMaterial();
				Material.prototype.copy.call( pointsMaterial, material );
				pointsMaterial.color.copy( material.color );
				pointsMaterial.map = material.map;
				pointsMaterial.sizeAttenuation = false; // glTF spec says points should be 1px

				this.cache.add( cacheKey, pointsMaterial );

			}

			material = pointsMaterial;

		} else if ( mesh.isLine ) {

			const cacheKey = 'LineBasicMaterial:' + material.uuid;

			let lineMaterial = this.cache.get( cacheKey );

			if ( ! lineMaterial ) {

				lineMaterial = new LineBasicMaterial();
				Material.prototype.copy.call( lineMaterial, material );
				lineMaterial.color.copy( material.color );
				lineMaterial.map = material.map;

				this.cache.add( cacheKey, lineMaterial );

			}

			material = lineMaterial;

		}

		// Clone the material if it will be modified
		if ( useDerivativeTangents || useVertexColors || useFlatShading ) {

			let cacheKey = 'ClonedMaterial:' + material.uuid + ':';

			if ( useDerivativeTangents ) cacheKey += 'derivative-tangents:';
			if ( useVertexColors ) cacheKey += 'vertex-colors:';
			if ( useFlatShading ) cacheKey += 'flat-shading:';

			let cachedMaterial = this.cache.get( cacheKey );

			if ( ! cachedMaterial ) {

				cachedMaterial = material.clone();

				if ( useVertexColors ) cachedMaterial.vertexColors = true;
				if ( useFlatShading ) cachedMaterial.flatShading = true;

				if ( useDerivativeTangents ) {

					// https://github.com/mrdoob/three.js/issues/11438#issuecomment-507003995
					if ( cachedMaterial.normalScale ) cachedMaterial.normalScale.y *= - 1;
					if ( cachedMaterial.clearcoatNormalScale ) cachedMaterial.clearcoatNormalScale.y *= - 1;

				}

				this.cache.add( cacheKey, cachedMaterial );

				this.associations.set( cachedMaterial, this.associations.get( material ) );

			}

			material = cachedMaterial;

		}

		mesh.material = material;

	}

	getMaterialType( /* materialIndex */ ) {

		return MeshStandardMaterial;

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#materials
	 * @param {number} materialIndex
	 * @return {Promise<Material>}
	 */
	loadMaterial( materialIndex ) {

		const parser = this;
		const json = this.json;
		const extensions = this.extensions;
		const materialDef = json.materials[ materialIndex ];

		let materialType;
		const materialParams = {};
		const materialExtensions = materialDef.extensions || {};

		const pending = [];

		if ( materialExtensions[ EXTENSIONS.KHR_MATERIALS_UNLIT ] ) {

			const kmuExtension = extensions[ EXTENSIONS.KHR_MATERIALS_UNLIT ];
			materialType = kmuExtension.getMaterialType();
			pending.push( kmuExtension.extendParams( materialParams, materialDef, parser ) );

		} else {

			// Specification:
			// https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#metallic-roughness-material

			const metallicRoughness = materialDef.pbrMetallicRoughness || {};

			materialParams.color = new Color( 1.0, 1.0, 1.0 );
			materialParams.opacity = 1.0;

			if ( Array.isArray( metallicRoughness.baseColorFactor ) ) {

				const array = metallicRoughness.baseColorFactor;

				materialParams.color.setRGB( array[ 0 ], array[ 1 ], array[ 2 ], LinearSRGBColorSpace );
				materialParams.opacity = array[ 3 ];

			}

			if ( metallicRoughness.baseColorTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'map', metallicRoughness.baseColorTexture, SRGBColorSpace ) );

			}

			materialParams.metalness = metallicRoughness.metallicFactor !== undefined ? metallicRoughness.metallicFactor : 1.0;
			materialParams.roughness = metallicRoughness.roughnessFactor !== undefined ? metallicRoughness.roughnessFactor : 1.0;

			if ( metallicRoughness.metallicRoughnessTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'metalnessMap', metallicRoughness.metallicRoughnessTexture ) );
				pending.push( parser.assignTexture( materialParams, 'roughnessMap', metallicRoughness.metallicRoughnessTexture ) );

			}

			materialType = this._invokeOne( function ( ext ) {

				return ext.getMaterialType && ext.getMaterialType( materialIndex );

			} );

			pending.push( Promise.all( this._invokeAll( function ( ext ) {

				return ext.extendMaterialParams && ext.extendMaterialParams( materialIndex, materialParams );

			} ) ) );

		}

		if ( materialDef.doubleSided === true ) {

			materialParams.side = DoubleSide;

		}

		const alphaMode = materialDef.alphaMode || ALPHA_MODES.OPAQUE;

		if ( alphaMode === ALPHA_MODES.BLEND ) {

			materialParams.transparent = true;

			// See: https://github.com/mrdoob/three.js/issues/17706
			materialParams.depthWrite = false;

		} else {

			materialParams.transparent = false;

			if ( alphaMode === ALPHA_MODES.MASK ) {

				materialParams.alphaTest = materialDef.alphaCutoff !== undefined ? materialDef.alphaCutoff : 0.5;

			}

		}

		if ( materialDef.normalTexture !== undefined && materialType !== MeshBasicMaterial ) {

			pending.push( parser.assignTexture( materialParams, 'normalMap', materialDef.normalTexture ) );

			materialParams.normalScale = new Vector2( 1, 1 );

			if ( materialDef.normalTexture.scale !== undefined ) {

				const scale = materialDef.normalTexture.scale;

				materialParams.normalScale.set( scale, scale );

			}

		}

		if ( materialDef.occlusionTexture !== undefined && materialType !== MeshBasicMaterial ) {

			pending.push( parser.assignTexture( materialParams, 'aoMap', materialDef.occlusionTexture ) );

			if ( materialDef.occlusionTexture.strength !== undefined ) {

				materialParams.aoMapIntensity = materialDef.occlusionTexture.strength;

			}

		}

		if ( materialDef.emissiveFactor !== undefined && materialType !== MeshBasicMaterial ) {

			const emissiveFactor = materialDef.emissiveFactor;
			materialParams.emissive = new Color().setRGB( emissiveFactor[ 0 ], emissiveFactor[ 1 ], emissiveFactor[ 2 ], LinearSRGBColorSpace );

		}

		if ( materialDef.emissiveTexture !== undefined && materialType !== MeshBasicMaterial ) {

			pending.push( parser.assignTexture( materialParams, 'emissiveMap', materialDef.emissiveTexture, SRGBColorSpace ) );

		}

		return Promise.all( pending ).then( function () {

			const material = new materialType( materialParams );

			if ( materialDef.name ) material.name = materialDef.name;

			assignExtrasToUserData( material, materialDef );

			parser.associations.set( material, { materials: materialIndex } );

			if ( materialDef.extensions ) addUnknownExtensionsToUserData( extensions, material, materialDef );

			return material;

		} );

	}

	/** When Object3D instances are targeted by animation, they need unique names. */
	createUniqueName( originalName ) {

		const sanitizedName = PropertyBinding.sanitizeNodeName( originalName || '' );

		if ( sanitizedName in this.nodeNamesUsed ) {

			return sanitizedName + '_' + ( ++ this.nodeNamesUsed[ sanitizedName ] );

		} else {

			this.nodeNamesUsed[ sanitizedName ] = 0;

			return sanitizedName;

		}

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#geometry
	 *
	 * Creates BufferGeometries from primitives.
	 *
	 * @param {Array<GLTF.Primitive>} primitives
	 * @return {Promise<Array<BufferGeometry>>}
	 */
	loadGeometries( primitives ) {

		const parser = this;
		const extensions = this.extensions;
		const cache = this.primitiveCache;

		function createDracoPrimitive( primitive ) {

			return extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ]
				.decodePrimitive( primitive, parser )
				.then( function ( geometry ) {

					return addPrimitiveAttributes( geometry, primitive, parser );

				} );

		}

		const pending = [];

		for ( let i = 0, il = primitives.length; i < il; i ++ ) {

			const primitive = primitives[ i ];
			const cacheKey = createPrimitiveKey( primitive );

			// See if we've already created this geometry
			const cached = cache[ cacheKey ];

			if ( cached ) {

				// Use the cached geometry if it exists
				pending.push( cached.promise );

			} else {

				let geometryPromise;

				if ( primitive.extensions && primitive.extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ] ) {

					// Use DRACO geometry if available
					geometryPromise = createDracoPrimitive( primitive );

				} else {

					// Otherwise create a new geometry
					geometryPromise = addPrimitiveAttributes( new BufferGeometry(), primitive, parser );

				}

				// Cache this geometry
				cache[ cacheKey ] = { primitive: primitive, promise: geometryPromise };

				pending.push( geometryPromise );

			}

		}

		return Promise.all( pending );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#meshes
	 * @param {number} meshIndex
	 * @return {Promise<Group|Mesh|SkinnedMesh>}
	 */
	loadMesh( meshIndex ) {

		const parser = this;
		const json = this.json;
		const extensions = this.extensions;

		const meshDef = json.meshes[ meshIndex ];
		const primitives = meshDef.primitives;

		const pending = [];

		for ( let i = 0, il = primitives.length; i < il; i ++ ) {

			const material = primitives[ i ].material === undefined
				? createDefaultMaterial( this.cache )
				: this.getDependency( 'material', primitives[ i ].material );

			pending.push( material );

		}

		pending.push( parser.loadGeometries( primitives ) );

		return Promise.all( pending ).then( function ( results ) {

			const materials = results.slice( 0, results.length - 1 );
			const geometries = results[ results.length - 1 ];

			const meshes = [];

			for ( let i = 0, il = geometries.length; i < il; i ++ ) {

				const geometry = geometries[ i ];
				const primitive = primitives[ i ];

				// 1. create Mesh

				let mesh;

				const material = materials[ i ];

				if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLES ||
						primitive.mode === WEBGL_CONSTANTS.TRIANGLE_STRIP ||
						primitive.mode === WEBGL_CONSTANTS.TRIANGLE_FAN ||
						primitive.mode === undefined ) {

					// .isSkinnedMesh isn't in glTF spec. See ._markDefs()
					mesh = meshDef.isSkinnedMesh === true
						? new SkinnedMesh( geometry, material )
						: new Mesh( geometry, material );

					if ( mesh.isSkinnedMesh === true ) {

						// normalize skin weights to fix malformed assets (see #15319)
						mesh.normalizeSkinWeights();

					}

					if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLE_STRIP ) {

						mesh.geometry = toTrianglesDrawMode( mesh.geometry, TriangleStripDrawMode );

					} else if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLE_FAN ) {

						mesh.geometry = toTrianglesDrawMode( mesh.geometry, TriangleFanDrawMode );

					}

				} else if ( primitive.mode === WEBGL_CONSTANTS.LINES ) {

					mesh = new LineSegments( geometry, material );

				} else if ( primitive.mode === WEBGL_CONSTANTS.LINE_STRIP ) {

					mesh = new Line( geometry, material );

				} else if ( primitive.mode === WEBGL_CONSTANTS.LINE_LOOP ) {

					mesh = new LineLoop( geometry, material );

				} else if ( primitive.mode === WEBGL_CONSTANTS.POINTS ) {

					mesh = new Points( geometry, material );

				} else {

					throw new Error( 'THREE.GLTFLoader: Primitive mode unsupported: ' + primitive.mode );

				}

				if ( Object.keys( mesh.geometry.morphAttributes ).length > 0 ) {

					updateMorphTargets( mesh, meshDef );

				}

				mesh.name = parser.createUniqueName( meshDef.name || ( 'mesh_' + meshIndex ) );

				assignExtrasToUserData( mesh, meshDef );

				if ( primitive.extensions ) addUnknownExtensionsToUserData( extensions, mesh, primitive );

				parser.assignFinalMaterial( mesh );

				meshes.push( mesh );

			}

			for ( let i = 0, il = meshes.length; i < il; i ++ ) {

				parser.associations.set( meshes[ i ], {
					meshes: meshIndex,
					primitives: i
				} );

			}

			if ( meshes.length === 1 ) {

				if ( meshDef.extensions ) addUnknownExtensionsToUserData( extensions, meshes[ 0 ], meshDef );

				return meshes[ 0 ];

			}

			const group = new Group();

			if ( meshDef.extensions ) addUnknownExtensionsToUserData( extensions, group, meshDef );

			parser.associations.set( group, { meshes: meshIndex } );

			for ( let i = 0, il = meshes.length; i < il; i ++ ) {

				group.add( meshes[ i ] );

			}

			return group;

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#cameras
	 * @param {number} cameraIndex
	 * @return {Promise<THREE.Camera>}
	 */
	loadCamera( cameraIndex ) {

		let camera;
		const cameraDef = this.json.cameras[ cameraIndex ];
		const params = cameraDef[ cameraDef.type ];

		if ( ! params ) {

			console.warn( 'THREE.GLTFLoader: Missing camera parameters.' );
			return;

		}

		if ( cameraDef.type === 'perspective' ) {

			camera = new PerspectiveCamera( MathUtils.radToDeg( params.yfov ), params.aspectRatio || 1, params.znear || 1, params.zfar || 2e6 );

		} else if ( cameraDef.type === 'orthographic' ) {

			camera = new OrthographicCamera( - params.xmag, params.xmag, params.ymag, - params.ymag, params.znear, params.zfar );

		}

		if ( cameraDef.name ) camera.name = this.createUniqueName( cameraDef.name );

		assignExtrasToUserData( camera, cameraDef );

		return Promise.resolve( camera );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#skins
	 * @param {number} skinIndex
	 * @return {Promise<Skeleton>}
	 */
	loadSkin( skinIndex ) {

		const skinDef = this.json.skins[ skinIndex ];

		const pending = [];

		for ( let i = 0, il = skinDef.joints.length; i < il; i ++ ) {

			pending.push( this._loadNodeShallow( skinDef.joints[ i ] ) );

		}

		if ( skinDef.inverseBindMatrices !== undefined ) {

			pending.push( this.getDependency( 'accessor', skinDef.inverseBindMatrices ) );

		} else {

			pending.push( null );

		}

		return Promise.all( pending ).then( function ( results ) {

			const inverseBindMatrices = results.pop();
			const jointNodes = results;

			// Note that bones (joint nodes) may or may not be in the
			// scene graph at this time.

			const bones = [];
			const boneInverses = [];

			for ( let i = 0, il = jointNodes.length; i < il; i ++ ) {

				const jointNode = jointNodes[ i ];

				if ( jointNode ) {

					bones.push( jointNode );

					const mat = new Matrix4();

					if ( inverseBindMatrices !== null ) {

						mat.fromArray( inverseBindMatrices.array, i * 16 );

					}

					boneInverses.push( mat );

				} else {

					console.warn( 'THREE.GLTFLoader: Joint "%s" could not be found.', skinDef.joints[ i ] );

				}

			}

			return new Skeleton( bones, boneInverses );

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#animations
	 * @param {number} animationIndex
	 * @return {Promise<AnimationClip>}
	 */
	loadAnimation( animationIndex ) {

		const json = this.json;
		const parser = this;

		const animationDef = json.animations[ animationIndex ];
		const animationName = animationDef.name ? animationDef.name : 'animation_' + animationIndex;

		const pendingNodes = [];
		const pendingInputAccessors = [];
		const pendingOutputAccessors = [];
		const pendingSamplers = [];
		const pendingTargets = [];

		for ( let i = 0, il = animationDef.channels.length; i < il; i ++ ) {

			const channel = animationDef.channels[ i ];
			const sampler = animationDef.samplers[ channel.sampler ];
			const target = channel.target;
			const name = target.node;
			const input = animationDef.parameters !== undefined ? animationDef.parameters[ sampler.input ] : sampler.input;
			const output = animationDef.parameters !== undefined ? animationDef.parameters[ sampler.output ] : sampler.output;

			if ( target.node === undefined ) continue;

			pendingNodes.push( this.getDependency( 'node', name ) );
			pendingInputAccessors.push( this.getDependency( 'accessor', input ) );
			pendingOutputAccessors.push( this.getDependency( 'accessor', output ) );
			pendingSamplers.push( sampler );
			pendingTargets.push( target );

		}

		return Promise.all( [

			Promise.all( pendingNodes ),
			Promise.all( pendingInputAccessors ),
			Promise.all( pendingOutputAccessors ),
			Promise.all( pendingSamplers ),
			Promise.all( pendingTargets )

		] ).then( function ( dependencies ) {

			const nodes = dependencies[ 0 ];
			const inputAccessors = dependencies[ 1 ];
			const outputAccessors = dependencies[ 2 ];
			const samplers = dependencies[ 3 ];
			const targets = dependencies[ 4 ];

			const tracks = [];

			for ( let i = 0, il = nodes.length; i < il; i ++ ) {

				const node = nodes[ i ];
				const inputAccessor = inputAccessors[ i ];
				const outputAccessor = outputAccessors[ i ];
				const sampler = samplers[ i ];
				const target = targets[ i ];

				if ( node === undefined ) continue;

				if ( node.updateMatrix ) {

					node.updateMatrix();

				}

				const createdTracks = parser._createAnimationTracks( node, inputAccessor, outputAccessor, sampler, target );

				if ( createdTracks ) {

					for ( let k = 0; k < createdTracks.length; k ++ ) {

						tracks.push( createdTracks[ k ] );

					}

				}

			}

			return new AnimationClip( animationName, undefined, tracks );

		} );

	}

	createNodeMesh( nodeIndex ) {

		const json = this.json;
		const parser = this;
		const nodeDef = json.nodes[ nodeIndex ];

		if ( nodeDef.mesh === undefined ) return null;

		return parser.getDependency( 'mesh', nodeDef.mesh ).then( function ( mesh ) {

			const node = parser._getNodeRef( parser.meshCache, nodeDef.mesh, mesh );

			// if weights are provided on the node, override weights on the mesh.
			if ( nodeDef.weights !== undefined ) {

				node.traverse( function ( o ) {

					if ( ! o.isMesh ) return;

					for ( let i = 0, il = nodeDef.weights.length; i < il; i ++ ) {

						o.morphTargetInfluences[ i ] = nodeDef.weights[ i ];

					}

				} );

			}

			return node;

		} );

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#nodes-and-hierarchy
	 * @param {number} nodeIndex
	 * @return {Promise<Object3D>}
	 */
	loadNode( nodeIndex ) {

		const json = this.json;
		const parser = this;

		const nodeDef = json.nodes[ nodeIndex ];

		const nodePending = parser._loadNodeShallow( nodeIndex );

		const childPending = [];
		const childrenDef = nodeDef.children || [];

		for ( let i = 0, il = childrenDef.length; i < il; i ++ ) {

			childPending.push( parser.getDependency( 'node', childrenDef[ i ] ) );

		}

		const skeletonPending = nodeDef.skin === undefined
			? Promise.resolve( null )
			: parser.getDependency( 'skin', nodeDef.skin );

		return Promise.all( [
			nodePending,
			Promise.all( childPending ),
			skeletonPending
		] ).then( function ( results ) {

			const node = results[ 0 ];
			const children = results[ 1 ];
			const skeleton = results[ 2 ];

			if ( skeleton !== null ) {

				// This full traverse should be fine because
				// child glTF nodes have not been added to this node yet.
				node.traverse( function ( mesh ) {

					if ( ! mesh.isSkinnedMesh ) return;

					mesh.bind( skeleton, _identityMatrix );

				} );

			}

			for ( let i = 0, il = children.length; i < il; i ++ ) {

				node.add( children[ i ] );

			}

			return node;

		} );

	}

	// ._loadNodeShallow() parses a single node.
	// skin and child nodes are created and added in .loadNode() (no '_' prefix).
	_loadNodeShallow( nodeIndex ) {

		const json = this.json;
		const extensions = this.extensions;
		const parser = this;

		// This method is called from .loadNode() and .loadSkin().
		// Cache a node to avoid duplication.

		if ( this.nodeCache[ nodeIndex ] !== undefined ) {

			return this.nodeCache[ nodeIndex ];

		}

		const nodeDef = json.nodes[ nodeIndex ];

		// reserve node's name before its dependencies, so the root has the intended name.
		const nodeName = nodeDef.name ? parser.createUniqueName( nodeDef.name ) : '';

		const pending = [];

		const meshPromise = parser._invokeOne( function ( ext ) {

			return ext.createNodeMesh && ext.createNodeMesh( nodeIndex );

		} );

		if ( meshPromise ) {

			pending.push( meshPromise );

		}

		if ( nodeDef.camera !== undefined ) {

			pending.push( parser.getDependency( 'camera', nodeDef.camera ).then( function ( camera ) {

				return parser._getNodeRef( parser.cameraCache, nodeDef.camera, camera );

			} ) );

		}

		parser._invokeAll( function ( ext ) {

			return ext.createNodeAttachment && ext.createNodeAttachment( nodeIndex );

		} ).forEach( function ( promise ) {

			pending.push( promise );

		} );

		this.nodeCache[ nodeIndex ] = Promise.all( pending ).then( function ( objects ) {

			let node;

			// .isBone isn't in glTF spec. See ._markDefs
			if ( nodeDef.isBone === true ) {

				node = new Bone();

			} else if ( objects.length > 1 ) {

				node = new Group();

			} else if ( objects.length === 1 ) {

				node = objects[ 0 ];

			} else {

				node = new Object3D();

			}

			if ( node !== objects[ 0 ] ) {

				for ( let i = 0, il = objects.length; i < il; i ++ ) {

					node.add( objects[ i ] );

				}

			}

			if ( nodeDef.name ) {

				node.userData.name = nodeDef.name;
				node.name = nodeName;

			}

			assignExtrasToUserData( node, nodeDef );

			if ( nodeDef.extensions ) addUnknownExtensionsToUserData( extensions, node, nodeDef );

			if ( nodeDef.matrix !== undefined ) {

				const matrix = new Matrix4();
				matrix.fromArray( nodeDef.matrix );
				node.applyMatrix4( matrix );

			} else {

				if ( nodeDef.translation !== undefined ) {

					node.position.fromArray( nodeDef.translation );

				}

				if ( nodeDef.rotation !== undefined ) {

					node.quaternion.fromArray( nodeDef.rotation );

				}

				if ( nodeDef.scale !== undefined ) {

					node.scale.fromArray( nodeDef.scale );

				}

			}

			if ( ! parser.associations.has( node ) ) {

				parser.associations.set( node, {} );

			}

			parser.associations.get( node ).nodes = nodeIndex;

			return node;

		} );

		return this.nodeCache[ nodeIndex ];

	}

	/**
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#scenes
	 * @param {number} sceneIndex
	 * @return {Promise<Group>}
	 */
	loadScene( sceneIndex ) {

		const extensions = this.extensions;
		const sceneDef = this.json.scenes[ sceneIndex ];
		const parser = this;

		// Loader returns Group, not Scene.
		// See: https://github.com/mrdoob/three.js/issues/18342#issuecomment-578981172
		const scene = new Group();
		if ( sceneDef.name ) scene.name = parser.createUniqueName( sceneDef.name );

		assignExtrasToUserData( scene, sceneDef );

		if ( sceneDef.extensions ) addUnknownExtensionsToUserData( extensions, scene, sceneDef );

		const nodeIds = sceneDef.nodes || [];

		const pending = [];

		for ( let i = 0, il = nodeIds.length; i < il; i ++ ) {

			pending.push( parser.getDependency( 'node', nodeIds[ i ] ) );

		}

		return Promise.all( pending ).then( function ( nodes ) {

			for ( let i = 0, il = nodes.length; i < il; i ++ ) {

				scene.add( nodes[ i ] );

			}

			// Removes dangling associations, associations that reference a node that
			// didn't make it into the scene.
			const reduceAssociations = ( node ) => {

				const reducedAssociations = new Map();

				for ( const [ key, value ] of parser.associations ) {

					if ( key instanceof Material || key instanceof Texture ) {

						reducedAssociations.set( key, value );

					}

				}

				node.traverse( ( node ) => {

					const mappings = parser.associations.get( node );

					if ( mappings != null ) {

						reducedAssociations.set( node, mappings );

					}

				} );

				return reducedAssociations;

			};

			parser.associations = reduceAssociations( scene );

			return scene;

		} );

	}

	_createAnimationTracks( node, inputAccessor, outputAccessor, sampler, target ) {

		const tracks = [];

		const targetName = node.name ? node.name : node.uuid;
		const targetNames = [];

		if ( PATH_PROPERTIES[ target.path ] === PATH_PROPERTIES.weights ) {

			node.traverse( function ( object ) {

				if ( object.morphTargetInfluences ) {

					targetNames.push( object.name ? object.name : object.uuid );

				}

			} );

		} else {

			targetNames.push( targetName );

		}

		let TypedKeyframeTrack;

		switch ( PATH_PROPERTIES[ target.path ] ) {

			case PATH_PROPERTIES.weights:

				TypedKeyframeTrack = NumberKeyframeTrack;
				break;

			case PATH_PROPERTIES.rotation:

				TypedKeyframeTrack = QuaternionKeyframeTrack;
				break;

			case PATH_PROPERTIES.position:
			case PATH_PROPERTIES.scale:

				TypedKeyframeTrack = VectorKeyframeTrack;
				break;

			default:

				switch ( outputAccessor.itemSize ) {

					case 1:
						TypedKeyframeTrack = NumberKeyframeTrack;
						break;
					case 2:
					case 3:
					default:
						TypedKeyframeTrack = VectorKeyframeTrack;
						break;

				}

				break;

		}

		const interpolation = sampler.interpolation !== undefined ? INTERPOLATION[ sampler.interpolation ] : InterpolateLinear;


		const outputArray = this._getArrayFromAccessor( outputAccessor );

		for ( let j = 0, jl = targetNames.length; j < jl; j ++ ) {

			const track = new TypedKeyframeTrack(
				targetNames[ j ] + '.' + PATH_PROPERTIES[ target.path ],
				inputAccessor.array,
				outputArray,
				interpolation
			);

			// Override interpolation with custom factory method.
			if ( sampler.interpolation === 'CUBICSPLINE' ) {

				this._createCubicSplineTrackInterpolant( track );

			}

			tracks.push( track );

		}

		return tracks;

	}

	_getArrayFromAccessor( accessor ) {

		let outputArray = accessor.array;

		if ( accessor.normalized ) {

			const scale = getNormalizedComponentScale( outputArray.constructor );
			const scaled = new Float32Array( outputArray.length );

			for ( let j = 0, jl = outputArray.length; j < jl; j ++ ) {

				scaled[ j ] = outputArray[ j ] * scale;

			}

			outputArray = scaled;

		}

		return outputArray;

	}

	_createCubicSplineTrackInterpolant( track ) {

		track.createInterpolant = function InterpolantFactoryMethodGLTFCubicSpline( result ) {

			// A CUBICSPLINE keyframe in glTF has three output values for each input value,
			// representing inTangent, splineVertex, and outTangent. As a result, track.getValueSize()
			// must be divided by three to get the interpolant's sampleSize argument.

			const interpolantType = ( this instanceof QuaternionKeyframeTrack ) ? GLTFCubicSplineQuaternionInterpolant : GLTFCubicSplineInterpolant;

			return new interpolantType( this.times, this.values, this.getValueSize() / 3, result );

		};

		// Mark as CUBICSPLINE. `track.getInterpolation()` doesn't support custom interpolants.
		track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline = true;

	}

}

/**
 * @param {BufferGeometry} geometry
 * @param {GLTF.Primitive} primitiveDef
 * @param {GLTFParser} parser
 */
function computeBounds( geometry, primitiveDef, parser ) {

	const attributes = primitiveDef.attributes;

	const box = new Box3();

	if ( attributes.POSITION !== undefined ) {

		const accessor = parser.json.accessors[ attributes.POSITION ];

		const min = accessor.min;
		const max = accessor.max;

		// glTF requires 'min' and 'max', but VRM (which extends glTF) currently ignores that requirement.

		if ( min !== undefined && max !== undefined ) {

			box.set(
				new Vector3( min[ 0 ], min[ 1 ], min[ 2 ] ),
				new Vector3( max[ 0 ], max[ 1 ], max[ 2 ] )
			);

			if ( accessor.normalized ) {

				const boxScale = getNormalizedComponentScale( WEBGL_COMPONENT_TYPES[ accessor.componentType ] );
				box.min.multiplyScalar( boxScale );
				box.max.multiplyScalar( boxScale );

			}

		} else {

			console.warn( 'THREE.GLTFLoader: Missing min/max properties for accessor POSITION.' );

			return;

		}

	} else {

		return;

	}

	const targets = primitiveDef.targets;

	if ( targets !== undefined ) {

		const maxDisplacement = new Vector3();
		const vector = new Vector3();

		for ( let i = 0, il = targets.length; i < il; i ++ ) {

			const target = targets[ i ];

			if ( target.POSITION !== undefined ) {

				const accessor = parser.json.accessors[ target.POSITION ];
				const min = accessor.min;
				const max = accessor.max;

				// glTF requires 'min' and 'max', but VRM (which extends glTF) currently ignores that requirement.

				if ( min !== undefined && max !== undefined ) {

					// we need to get max of absolute components because target weight is [-1,1]
					vector.setX( Math.max( Math.abs( min[ 0 ] ), Math.abs( max[ 0 ] ) ) );
					vector.setY( Math.max( Math.abs( min[ 1 ] ), Math.abs( max[ 1 ] ) ) );
					vector.setZ( Math.max( Math.abs( min[ 2 ] ), Math.abs( max[ 2 ] ) ) );


					if ( accessor.normalized ) {

						const boxScale = getNormalizedComponentScale( WEBGL_COMPONENT_TYPES[ accessor.componentType ] );
						vector.multiplyScalar( boxScale );

					}

					// Note: this assumes that the sum of all weights is at most 1. This isn't quite correct - it's more conservative
					// to assume that each target can have a max weight of 1. However, for some use cases - notably, when morph targets
					// are used to implement key-frame animations and as such only two are active at a time - this results in very large
					// boxes. So for now we make a box that's sometimes a touch too small but is hopefully mostly of reasonable size.
					maxDisplacement.max( vector );

				} else {

					console.warn( 'THREE.GLTFLoader: Missing min/max properties for accessor POSITION.' );

				}

			}

		}

		// As per comment above this box isn't conservative, but has a reasonable size for a very large number of morph targets.
		box.expandByVector( maxDisplacement );

	}

	geometry.boundingBox = box;

	const sphere = new Sphere();

	box.getCenter( sphere.center );
	sphere.radius = box.min.distanceTo( box.max ) / 2;

	geometry.boundingSphere = sphere;

}

/**
 * @param {BufferGeometry} geometry
 * @param {GLTF.Primitive} primitiveDef
 * @param {GLTFParser} parser
 * @return {Promise<BufferGeometry>}
 */
function addPrimitiveAttributes( geometry, primitiveDef, parser ) {

	const attributes = primitiveDef.attributes;

	const pending = [];

	function assignAttributeAccessor( accessorIndex, attributeName ) {

		return parser.getDependency( 'accessor', accessorIndex )
			.then( function ( accessor ) {

				geometry.setAttribute( attributeName, accessor );

			} );

	}

	for ( const gltfAttributeName in attributes ) {

		const threeAttributeName = ATTRIBUTES[ gltfAttributeName ] || gltfAttributeName.toLowerCase();

		// Skip attributes already provided by e.g. Draco extension.
		if ( threeAttributeName in geometry.attributes ) continue;

		pending.push( assignAttributeAccessor( attributes[ gltfAttributeName ], threeAttributeName ) );

	}

	if ( primitiveDef.indices !== undefined && ! geometry.index ) {

		const accessor = parser.getDependency( 'accessor', primitiveDef.indices ).then( function ( accessor ) {

			geometry.setIndex( accessor );

		} );

		pending.push( accessor );

	}

	if ( ColorManagement.workingColorSpace !== LinearSRGBColorSpace && 'COLOR_0' in attributes ) {

		console.warn( `THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${ColorManagement.workingColorSpace}" not supported.` );

	}

	assignExtrasToUserData( geometry, primitiveDef );

	computeBounds( geometry, primitiveDef, parser );

	return Promise.all( pending ).then( function () {

		return primitiveDef.targets !== undefined
			? addMorphTargets( geometry, primitiveDef.targets, parser )
			: geometry;

	} );

}


/* ===== Kluft in 3D: Drachengrube und Midlane. Wird erst geladen, wenn ein Spiel sie braucht.
   Modelle und Bodentexturen: Riot Games (CommunityDragon, modelviewer.lol), Bewegung und Szenen selbst gebaut. ===== */
const BASIS=new URL(".",import.meta.url).href;
const V3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),klemm=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),weich=x=>x*x*(3-2*x);
const zufall=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}};
const ruhig=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---- Dateien ---- */
const packs={};
const pack=n=>packs[n]||(packs[n]=(async()=>{const r=await fetch(BASIS+n);if(!r.ok)throw Error(n+" "+r.status);const b=await r.arrayBuffer(),l=new DataView(b).getUint32(0,true),i=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,l)));return f=>{const[o,k]=i[f];return b.slice(4+l+o,4+l+o+k)}})().catch(e=>{delete packs[n];throw e}));
const bild=(p,f)=>createImageBitmap(new Blob([p(f)]));
const tex=(img,o={})=>{const t=new T.Texture(img);t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;Object.assign(t,o);t.needsUpdate=true;return t};
function skn(b,ohne){
  const v=new DataView(b),n=v.getUint32(8,true),maj=v.getUint16(4,true),sub=[];let o=12;
  for(let i=0;i<n;i++,o+=80){let s="";for(let j=0;j<64;j++){const c=v.getUint8(o+j);if(!c)break;s+=String.fromCharCode(c)}sub.push({n:s,si:v.getUint32(o+72,true),ic:v.getUint32(o+76,true)})}
  if(maj>=4)o+=4;const ic=v.getUint32(o,true),vc=v.getUint32(o+4,true);o+=8;let sz=52;if(maj>=4){sz=v.getUint32(o,true);o+=48}
  const alle=new Uint16Array(b.slice(o,o+ic*2)),I=[];o+=ic*2;sub.filter(s=>!ohne||!ohne.test(s.n)).forEach(s=>{for(let i=0;i<s.ic;i++)I.push(alle[s.si+i])});
  const P=new Float32Array(vc*3),N=new Float32Array(vc*3),U=new Float32Array(vc*2);
  for(let i=0;i<vc;i++){const q=o+i*sz;for(let k=0;k<3;k++){P[i*3+k]=v.getFloat32(q+k*4,true);N[i*3+k]=v.getFloat32(q+32+k*4,true)}U[i*2]=v.getFloat32(q+44,true);U[i*2+1]=v.getFloat32(q+48,true)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(P,3));g.setAttribute("normal",new T.BufferAttribute(N,3));g.setAttribute("uv",new T.BufferAttribute(U,2));g.setIndex(I);return g;
}

/* ---- Buehne: ein Renderer fuer alles, damit nie zwei Grafikkontexte offen sind ---- */
let R=null,aktiv=null;
function buehne(host){
  if(!R){R=new T.WebGLRenderer({antialias:true,powerPreference:"high-performance"});R.domElement.className="kluft";R.domElement.setAttribute("aria-hidden","true")}
  if(aktiv)aktiv.zu();
  const S=new T.Scene(),K=new T.PerspectiveCamera(42,1,.1,260),uhr=new T.Clock(),tun=new Set();let lebt=true,pr=Math.min(devicePixelRatio||1,1.75),lang=0,bilder=0,ruettel=0;
  R.setPixelRatio(pr);host.prepend(R.domElement);
  const b={S,K,tun,host,breit:1,ruettel(x){if(!ruhig())ruettel=Math.max(ruettel,x)},
    /* laeuft d Sekunden und ruft f(0..1) */
    lauf(d,f){return new Promise(ok=>{let t=0;const x=dt=>{t+=dt;const k=klemm(t/d);f(k);if(k>=1){tun.delete(x);ok()}};tun.add(x)})},
    zu(){if(!lebt)return;lebt=false;ro.disconnect();S.traverse(o=>{if(o.isMesh||o.isSprite||o.isPoints){if(!o.userData.geteilt)o.geometry?.dispose?.();for(const m of[].concat(o.material||[])){if(!m.userData.geteilt){if(m.map&&!m.map.userData.geteilt)m.map.dispose();m.dispose()}}}});if(aktiv===b)aktiv=null;R.domElement.remove()}};
  const mass=()=>{const w=host.clientWidth||300,h=host.clientHeight||300;R.setSize(w,h,false);K.aspect=b.breit=w/h;K.updateProjectionMatrix();b.gross?.()};
  const ro=new ResizeObserver(mass);ro.observe(host);
  const bildl=()=>{if(!lebt)return;if(!host.isConnected){b.weg=(b.weg||0)+1;if(b.weg>90)return b.zu();requestAnimationFrame(bildl);return}b.weg=0;requestAnimationFrame(bildl);const dt=Math.min(.05,uhr.getDelta());
    for(const f of[...tun])f(dt);
    if(ruettel>.002){K.position.x+=(Math.random()-.5)*ruettel;K.position.y+=(Math.random()-.5)*ruettel;ruettel*=Math.pow(.004,dt)}
    R.render(S,K);
    /* langsames Geraet: Aufloesung runter statt ruckeln */
    if(document.visibilityState==="visible"){lang+=dt;if(++bilder>=70){if(lang/bilder>.03&&pr>.8){pr=Math.max(.75,pr*.78);R.setPixelRatio(pr);mass()}lang=0;bilder=0}}
  };
  aktiv=b;b.start=()=>{mass();uhr.start();requestAnimationFrame(bildl)};return b;
}
const punktTex=(()=>{let t;return()=>{if(!t){const c=document.createElement("canvas");c.width=c.height=64;const g=c.getContext("2d"),v=g.createRadialGradient(32,32,0,32,32,32);v.addColorStop(0,"#fff");v.addColorStop(.35,"rgba(255,255,255,.55)");v.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=v;g.fillRect(0,0,64,64);t=new T.CanvasTexture(c);t.userData.geteilt=true}return t}})();
const glanz=(farbe,s,o=1)=>{const m=new T.Sprite(new T.SpriteMaterial({map:punktTex(),color:farbe,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:o,fog:false}));m.scale.setScalar(s);return m};
/* Funken, Staub, Truemmer: ein Topf mit festen Plaetzen */
function funken(b,n=420){
  const p=new Float32Array(n*3).fill(-999),f=new Float32Array(n*3),g=new T.BufferGeometry(),d=Array.from({length:n},()=>({t:0,l:1,v:V3(),g:0,f:[1,1,1]}));let i=0;
  g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("color",new T.BufferAttribute(f,3));
  const m=new T.Points(g,new T.PointsMaterial({size:.34,map:punktTex(),vertexColors:true,blending:T.AdditiveBlending,depthWrite:false,transparent:true,sizeAttenuation:true}));m.frustumCulled=false;b.S.add(m);
  b.tun.add(dt=>{for(let j=0;j<n;j++){const x=d[j];if(x.t<=0)continue;x.t-=dt;if(x.t<=0){p[j*3+1]=-999;continue}x.v.y-=x.g*dt;p[j*3]+=x.v.x*dt;p[j*3+1]=Math.max(.05,p[j*3+1]+x.v.y*dt);p[j*3+2]+=x.v.z*dt;const h=x.t/x.l;for(let c=0;c<3;c++)f[j*3+c]=x.f[c]*h}g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true});
  return(ort,zahl,farbe,kraft=3,o={})=>{const c=new T.Color(farbe);if(ruhig())zahl=Math.ceil(zahl/4);while(zahl--){const x=d[i];x.l=x.t=(o.dauer||.8)*(.5+Math.random());x.g=o.schwer??6;x.v.set(Math.random()-.5,(o.hoch??.6)*Math.random(),Math.random()-.5).normalize().multiplyScalar(kraft*(.4+Math.random()));x.f=[c.r,c.g,c.b];const s=o.streu||.2;p[i*3]=ort.x+(Math.random()-.5)*s;p[i*3+1]=ort.y+(Math.random()-.5)*s;p[i*3+2]=ort.z+(Math.random()-.5)*s;i=(i+1)%n}};
}
const ring=(b,ort,farbe,r,d=.6)=>{const m=new T.Mesh(new T.RingGeometry(.82,1,48),new T.MeshBasicMaterial({color:farbe,transparent:true,blending:T.AdditiveBlending,side:2,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.copy(ort);m.position.y=Math.max(.08,ort.y);b.S.add(m);b.lauf(d,k=>{m.scale.setScalar(.2+r*(1-(1-k)**3));m.material.opacity=1-k}).then(()=>{b.S.remove(m);m.geometry.dispose();m.material.dispose()})};
const schatten=(s=1.3)=>{const m=new T.Mesh(new T.PlaneGeometry(s,s),new T.MeshBasicMaterial({map:punktTex(),color:0,transparent:true,opacity:.55,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.04;return m};

/* ---- Champs mit eurem Foto als Kopf ---- */
export const CHAMPS=["garen","darius","riven","leesin","ekko","teemo"];
const champs={};
const champ=n=>champs[n]||(champs[n]=new GLTFLoader().loadAsync(BASIS+"kluft-"+n+".glb").then(g=>{const box=new T.Box3().setFromObject(g.scene);g.hoch=box.max.y-box.min.y;return g}).catch(e=>{delete champs[n];throw e}));
/* Skelett samt Netz kopieren, sonst haengen alle am selben Skelett */
const kopie=q=>{const m=new Map(),k=q.clone(),geh=(a,b)=>{m.set(a,b);a.children.forEach((c,i)=>geh(c,b.children[i]))};geh(q,k);k.traverse(o=>{if(o.isSkinnedMesh){const alt=[...m].find(([,n])=>n===o)[0],b=alt.skeleton.bones.map(x=>m.get(x));o.bind(new T.Skeleton(b,alt.skeleton.boneInverses),alt.bindMatrix)}});return k};
const FARBEN=["#4d9bff","#ff5a4d","#f0c75e","#53d28c","#c77dff","#ff9f43","#5fe0e6","#ff7eb6"];
async function kopfBild(p,farbe){
  const c=document.createElement("canvas");c.width=c.height=256;const g=c.getContext("2d");g.save();g.beginPath();g.arc(128,128,116,0,7);g.clip();g.fillStyle="#13233f";g.fillRect(0,0,256,256);
  const i=p.foto&&await new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=p.foto});
  if(i){const s=Math.min(i.naturalWidth,i.naturalHeight),y=Math.max(0,(i.naturalHeight-s)*.22);g.drawImage(i,(i.naturalWidth-s)/2,y,s,s,8,8,240,240)}else{g.fillStyle="#fff";g.font="700 140px 'Segoe UI',sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(p.name.slice(0,1).toUpperCase(),128,136)}
  g.restore();g.lineWidth=13;g.strokeStyle=farbe;g.beginPath();g.arc(128,128,119,0,7);g.stroke();g.lineWidth=3;g.strokeStyle="rgba(0,0,0,.55)";g.beginPath();g.arc(128,128,111,0,7);g.stroke();
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function schild(name,farbe){
  const c=document.createElement("canvas");c.width=256;c.height=72;const g=c.getContext("2d");g.font="700 30px 'Segoe UI',sans-serif";g.textAlign="center";g.lineWidth=7;g.strokeStyle="#04070f";let n=name;while(g.measureText(n).width>236&&n.length>3)n=n.slice(0,-1);if(n!==name)n+=".";g.strokeText(n,128,32);g.fillStyle="#fff";g.fillText(n,128,32);
  g.fillStyle="#04070f";g.fillRect(28,46,200,18);g.fillStyle=farbe;g.fillRect(31,49,194,12);g.fillStyle="rgba(255,255,255,.35)";g.fillRect(31,49,194,4);g.fillStyle="rgba(0,0,0,.6)";for(let x=55;x<220;x+=24)g.fillRect(x,49,2,12);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
async function held(b,p,i,ich){
  const art=p.champ==="blitzcrank"||CHAMPS.includes(p.champ)?p.champ:CHAMPS[Math.floor(zufall(p.name)()*CHAMPS.length)],q=await champ(art).catch(()=>champ("garen")),G=new T.Group(),m=kopie(q.scene),farbe=ich?"#f0c75e":p.feind?"#ff4a45":FARBEN[i%FARBEN.length],mix=new T.AnimationMixer(m),clips={};
  q.animations.forEach(a=>clips[a.name]=mix.clipAction(a));m.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.userData.geteilt=true;[].concat(o.material).forEach(x=>{x.userData.geteilt=true;if(x.map)x.map.anisotropy=4})}});
  let kopf=null;m.traverse(o=>{if(!kopf&&/^head$/i.test(o.name))kopf=o});
  const gr=art==="teemo"?.82:1,kb=new T.Sprite(new T.SpriteMaterial({map:await kopfBild(p,farbe),transparent:true,fog:false})),sch=new T.Sprite(new T.SpriteMaterial({map:schild(p.name,ich?"#4fd06b":p.feind?"#ff4a45":"#4d9bff"),transparent:true,depthTest:false,fog:false}));
  kb.scale.setScalar(1.02*gr);sch.scale.set(2.1,.59,1);sch.renderOrder=5;G.add(m,schatten(1.7),kb,sch);b.S.add(G);
  const h={G,kb,sch,id:p.id,name:p.name,ich,clip:"",pose(n,o={}){if(h.clip===n&&!o.neu)return;const a=clips[n]||clips.idle,v=clips[h.clip];a.reset();a.timeScale=o.tempo||1;a.setLoop(o.einmal?T.LoopOnce:T.LoopRepeat,Infinity);a.clampWhenFinished=true;a.play();if(v&&v!==a)a.crossFadeFrom(v,o.blende??.18,false);h.clip=n}};
  const w=V3(),v=V3();mix.addEventListener("finished",()=>{if(h.danach){const d=h.danach;h.danach=null;d()}});
  b.tun.add(dt=>{mix.update(dt);if(kopf)kopf.scale.setScalar(.001);G.updateMatrixWorld(true);if(kopf){kopf.getWorldPosition(w);G.worldToLocal(w)}else w.set(0,1.7,0);sch.position.set(w.x,w.y+1.3*gr,w.z);/* Kopf ein Stueck zur Kamera, sonst steckt er im Kragen */v.copy(b.K.position);G.worldToLocal(v);v.sub(w).setLength(.55);kb.position.set(w.x+v.x,w.y+.38*gr+v.y*.4,w.z+v.z)});
  mix.setTime(i*.37);h.pose("idle",{blende:0});return h;
}

/* ---- Landschaft ---- */
function wald(b,blatt,orte,o={}){
  /* Blaetterdaecher aus den echten Baumtexturen: schraege Karten ueber einem Stamm, alles in einem Netz */
  const C=[[.02,.04,.3,.36],[.36,.02,.3,.32],[.62,.04,.36,.32],[.02,.44,.32,.36],[.3,.6,.3,.38]],P=[],U=[],N=[],F=[],z=zufall("wald"),TP=[],TN=[],q=new T.Quaternion(),e=new T.Euler(),v=V3();
  orte.forEach(([x,y,s])=>{
    const h=(2.6+z()*1.8)*s,dunkel=.55+z()*.5;
    for(let k=0;k<5;k++){const c=C[Math.floor(z()*C.length)],r=(k===4?1.5:1.9+z()*.9)*s,w=k/4*6.3+z(),d=k===4?0:.95*s;e.set((k===4?0:.5)*Math.cos(w)+(z()-.5)*.3,z()*6.3,(k===4?0:-.5)*Math.sin(w)+(z()-.5)*.3);q.setFromEuler(e);
      [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]].forEach(([a,b,u,t])=>{v.set(a*r,0,b*r).applyQuaternion(q);P.push(x+Math.sin(w)*d+v.x,h+(k===4?.6*s:0)+v.y,y+Math.cos(w)*d+v.z);U.push(c[0]+u*c[2],c[1]+t*c[3]);N.push(0,1,0);const f=dunkel*(k===4?1.25:1);F.push(f,f,f)})}
    for(let k=0;k<6;k++){const a=k/6*6.283,c=(k+1)/6*6.283,r=.24*s,X=(w,t,y0)=>TP.push(x+Math.sin(w)*t,y0,y+Math.cos(w)*t);X(a,r*1.5,0);X(c,r*1.5,0);X(c,r,h);X(a,r*1.5,0);X(c,r,h);X(a,r,h);for(let j=0;j<6;j++)TN.push(Math.sin(a),0,Math.cos(a))}
  });
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(P,3));g.setAttribute("uv",new T.Float32BufferAttribute(U,2));g.setAttribute("normal",new T.Float32BufferAttribute(N,3));g.setAttribute("color",new T.Float32BufferAttribute(F,3));
  const m=new T.Mesh(g,new T.MeshLambertMaterial({emissive:"#16281f",map:tex(blatt),vertexColors:true,alphaTest:.42,side:2,color:o.farbe||"#ffffff"}));m.material.color.multiplyScalar(o.hell||1.9);
  const tg=new T.BufferGeometry();tg.setAttribute("position",new T.Float32BufferAttribute(TP,3));tg.setAttribute("normal",new T.Float32BufferAttribute(TN,3));const st=new T.Mesh(tg,new T.MeshLambertMaterial({color:"#3b2c22",side:2}));b.S.add(m,st);
}
function felsen(b,orte,farbe="#5b6470"){
  const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,z=zufall("fels");const m0={};for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>x.toFixed(2)).join();m0[k]=m0[k]||.74+z()*.5;p.setXYZ(i,p.getX(i)*m0[k],p.getY(i)*m0[k],p.getZ(i)*m0[k])}g.computeVertexNormals();
  const m=new T.InstancedMesh(g,new T.MeshLambertMaterial({color:farbe,flatShading:true}),orte.length),o=new T.Object3D(),c=new T.Color();orte.forEach(([x,y,s,h=1],i)=>{o.position.set(x,s*h*.25,y);o.rotation.set(z()*.4,z()*6.3,z()*.4);o.scale.set(s*(1+z()*.5),s*h,s*(1+z()*.5));o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c.setScalar(.6+z()*.6))});b.S.add(m);
}
function wasser(b,breite,tiefe,farbe="#3fc4d8"){
  const m=new T.Mesh(new T.PlaneGeometry(breite,tiefe),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},f:{value:new T.Color(farbe)}},vertexShader:"varying vec2 u;varying vec3 w;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
    fragmentShader:"varying vec2 u;varying vec3 w;uniform float t;uniform vec3 f;float n(vec2 p){return sin(p.x*1.3+t)*sin(p.y*1.7-t*.8)+sin(p.x*2.9-t*1.3+p.y)*.5+sin(p.y*3.7+t*1.1-p.x*1.9)*.4;}void main(){float a=n(w.xz*1.15),l=smoothstep(.95,1.25,a)+smoothstep(.02,.0,abs(a-.35))*.35;float r=smoothstep(0.,.3,u.y)*smoothstep(1.,.7,u.y);gl_FragColor=vec4(f*(.42+l*.9),(.34+l*.4)*r);\n#include <colorspace_fragment>\n}"}));
  m.rotation.x=-Math.PI/2;m.position.y=.05;b.S.add(m);b.tun.add(dt=>m.material.uniforms.t.value+=dt);return m;
}

/* ================= Drachengrube ================= */
const DRACHEN={elder:{n:"Elder Dragon",f:"#58d8ff",y:2.5},hex:{n:"Hextech-Drache",f:"#5fe6ff",y:2.3},chem:{n:"Chemtech-Drache",f:"#8dff4a",y:2.3},air:{n:"Wolkendrache",f:"#d7f4ff",y:2.4}};
export const drachenName=a=>DRACHEN[a].n,ARTEN=Object.keys(DRACHEN);
export async function grube(host,{spieler,ich,art}){
  const p=await pack("kluft-grube.bin"),[pit,blatt]=await Promise.all([bild(p,"pit.jpg"),bild(p,"blatt.png")]);if(!host.isConnected)return null;
  const b=buehne(host),{S,K}=b,z=zufall("grube");S.background=new T.Color("#081522");S.fog=new T.Fog("#0a1c2b",13,38);
  S.add(new T.HemisphereLight("#a9d4ff","#1c3326",1.5));const sonne=new T.DirectionalLight("#ffe2b0",1.5);sonne.position.set(4,9,8);S.add(sonne);const glut=new T.PointLight("#58d8ff",40,18,1.6);glut.position.set(0,3.4,2.4);S.add(glut);
  const boden=new T.Mesh(new T.PlaneGeometry(27.5,27.5),new T.MeshLambertMaterial({map:(t=>{t.repeat.y=-1;t.offset.y=1;return t})(tex(pit,{wrapT:T.RepeatWrapping}))}));boden.material.color.setScalar(2.1);boden.rotation.x=-Math.PI/2;boden.position.set((.5-.325)*27.5,0,(.5-.785)*27.5);const drehb=new T.Group();drehb.add(boden);drehb.rotation.y=2.2;S.add(drehb);
  const rand=new T.Mesh(new T.CircleGeometry(60,40),new T.MeshLambertMaterial({color:"#13271f"}));rand.rotation.x=-Math.PI/2;rand.position.y=-.06;S.add(rand);
  const steine=[],baeume=[];for(let i=0;i<34;i++){const w=Math.PI*(.86+i/33*1.28),r=7.6+z()*1.6;steine.push([Math.cos(w)*r,Math.sin(w)*r,1.1+z()*1.1,1.5+z()*1.3])}for(let i=0;i<30;i++){const w=Math.PI*(.84+i/29*1.32),r=10.5+z()*6;baeume.push([Math.cos(w)*r,Math.sin(w)*r,1+z()*.7])}felsen(b,steine,"#53606b");wald(b,blatt,baeume,{hell:1.5});
  const f=funken(b),kopf=V3(0,3,2);
  /* Gluehwuermchen */
  const w0=[];for(let i=0;i<26;i++){const g=glanz(i%3?"#8ff5ff":"#ffd98a",.16+z()*.16,.8);g.userData.o=[(z()-.5)*17,.5+z()*5,(z()-.7)*12,z()*9];w0.push(g);S.add(g)}
  let zt=0,D=null,wut=0,rueck=0,tot=0,blick=0,nah=0;const licht={value:0},U={t:{value:0},fl:{value:.5},r:{value:0}};
  async function drache(a){
    const dn=DRACHEN[a],t=tex(await bild(p,a+".jpg")),g=skn(p(a+".skn")),m=new T.Mesh(g,new T.MeshLambertMaterial({map:t,side:2,emissive:"#ffffff",emissiveMap:t,emissiveIntensity:.42}));m.frustumCulled=false;
    m.material.onBeforeCompile=s=>{Object.assign(s.uniforms,{uT:U.t,uF:U.fl,uR:U.r,uL:licht});
      s.vertexShader="uniform float uT,uF,uR;\n"+s.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        float ax=abs(transformed.x),sg=sign(transformed.x),fw=max(0.,ax-42.);
        if(fw>0.){float a1=sin(uT*4.6)*uF+.22,a2=a1*.55+sin(uT*4.6-1.1)*uF*.9;float k=min(fw,95.),l=max(0.,fw-95.);transformed.x=sg*(42.+k*cos(a1)+l*cos(a1+a2*.6));transformed.y+=k*sin(a1)+l*sin(a1+a2*.6);transformed.z-=fw*.12;}
        float hz=smoothstep(35.,175.,transformed.z),tz=smoothstep(30.,190.,-transformed.z);
        transformed.x+=hz*sin(uT*1.3)*16.+tz*sin(uT*2.2+transformed.z*.02)*34.;transformed.y+=hz*(sin(uT*1.9)*9.+uR*42.)+tz*sin(uT*1.7)*14.;transformed.z-=hz*uR*24.;`);
      s.fragmentShader="uniform float uL;\n"+s.fragmentShader.replace("#include <dithering_fragment>","#include <dithering_fragment>\n gl_FragColor.rgb+=vec3(uL);")};
    const G=new T.Group();m.scale.set(-.0205,.0205,.0205);G.add(m);G.position.set(0,dn.y,-.6);const sch=schatten(8);sch.position.y=.06;S.add(sch);S.add(G);return{G,m,sch,a,...dn,weg(){S.remove(G,sch);g.dispose();t.dispose();m.material.dispose()}};
  }
  D=await drache(art);glut.color.set(D.f);if(aktiv!==b)return null;
  const leute=(await Promise.all(spieler.slice(0,10).map((s,i)=>held(b,s,i,s.id===ich)))).sort((a,c)=>(c.ich||0)-(a.ich||0));
  leute.forEach((h,i)=>{const seite=i%2?1:-1,k=Math.ceil((i+1)/2),w=seite*(.13+k*.3);h.G.position.set(Math.sin(w)*4.3,0,Math.cos(w)*3.7);h.G.rotation.y=Math.atan2(-h.G.position.x,-h.G.position.z-.6);h.pose("att",{tempo:.8+i*.07});h.att=true});
  const gross=()=>{const hoch=b.breit<1.05;K.fov=hoch?50:42;b.kd=hoch?13:12.4;b.ky=hoch?4.4:3.7;b.zy=hoch?2.5:3.5;K.updateProjectionMatrix()};b.gross=gross;gross();
  b.tun.add(dt=>{zt+=dt;U.t.value+=dt*(1+wut*.8);wut=Math.max(0,wut-dt*1.4);rueck=Math.max(0,rueck-dt*2.2);U.fl.value+=((tot?0:.44+wut*.2)-U.fl.value)*dt*4;U.r.value+=(Math.min(1,rueck+blick)-U.r.value)*Math.min(1,dt*9);licht.value=Math.max(0,licht.value-dt*3.4);blick=Math.max(0,blick-dt);
    if(!tot)D.G.position.y=D.y+Math.sin(zt*2.3)*.18;D.G.rotation.y=Math.sin(zt*.5)*.14;D.G.position.z=-.6-rueck*.5;
    w0.forEach(g=>{const[x,y,q,o]=g.userData.o;g.position.set(x+Math.sin(zt*.4+o)*1.1,y+Math.sin(zt*.7+o*2)*.5,q+Math.cos(zt*.3+o));g.material.opacity=.35+.5*Math.abs(Math.sin(zt*1.4+o))});
    glut.intensity=34+Math.sin(zt*7)*5+wut*50;nah+=((b.nah||0)-nah)*Math.min(1,dt*3);
    K.position.set(Math.sin(zt*.31)*.45,b.ky+Math.sin(zt*.9)*.07-nah*.7,b.kd-nah*2.3);K.lookAt(0,b.zy+nah*.35,-.4)});
  const api={b,name:()=>D.n,
    /* Treffer: 0..1 stark */
    treffer(st){if(tot)return;licht.value=.1+st*.35;rueck=Math.max(rueck,.12+st*.5);const o=V3((Math.random()-.5)*2.4,D.y+(Math.random()-.3)*1.2,1.3);f(o,8+Math.round(st*26),st>.55?"#ffb14a":D.f,2.4+st*3);if(st>.55){b.ruettel(.12+st*.12);leute.forEach(h=>f(V3(h.G.position.x*.6,1.3,h.G.position.z*.6),4,"#fff2c4",3))}},
    ansage(k){b.nah=k?0:1;if(!k){blick=.9;wut=1;b.ruettel(.16);f(V3(0,D.y+1,2.6),46,D.f,5,{hoch:.2,schwer:0,dauer:.7})}},
    smite(wer,gut){
      const o=V3(0,0,.4),h=leute.find(x=>x.id===wer);const s=new T.Mesh(new T.CylinderGeometry(.5,1.15,18,20,1,true),new T.MeshBasicMaterial({color:gut?"#ffd66b":"#7fc4ff",transparent:true,blending:T.AdditiveBlending,side:2,depthWrite:false}));s.position.set(0,9,.4);S.add(s);
      const kern=new T.Mesh(new T.CylinderGeometry(.16,.34,18,10,1,true),new T.MeshBasicMaterial({color:"#fff",transparent:true,blending:T.AdditiveBlending,depthWrite:false}));kern.position.copy(s.position);S.add(kern);
      const zick=[];for(let k=0;k<5;k++){const P=[];let x=(Math.random()-.5)*2.4,q=(Math.random()-.5)*1.6;for(let y=15;y>=0;y-=1.1){P.push(V3(x*(y/15)+(Math.random()-.5)*.9,y,.4+q*(y/15)+(Math.random()-.5)*.7))}const l=new T.Line(new T.BufferGeometry().setFromPoints(P),new T.LineBasicMaterial({color:"#fff6d0",transparent:true,blending:T.AdditiveBlending}));zick.push(l);S.add(l)}
      licht.value=1.1;rueck=1;b.ruettel(gut?.5:.3);ring(b,V3(0,.1,.4),gut?"#ffd66b":"#7fc4ff",6.5,.8);f(V3(0,2.4,1),gut?120:60,gut?"#ffd66b":"#9fd2ff",7,{dauer:1});if(h){h.pose("ult",{einmal:true,neu:true});h.danach=()=>h.pose("att")}
      b.lauf(.55,k=>{const a=1-k;s.material.opacity=a*.5;kern.material.opacity=a;s.scale.set(1+k*1.6,1,1+k*1.6);zick.forEach((l,i)=>{l.material.opacity=k<.6&&Math.random()>.35?a:0})}).then(()=>{[s,kern,...zick].forEach(x=>{S.remove(x);x.geometry.dispose();x.material.dispose()})});
    },
    tot(sieger=[]){if(tot)return;tot=1;b.nah=.35;const y0=D.G.position.y;b.ruettel(.35);f(V3(0,D.y,.6),110,D.f,5,{dauer:1.3});b.lauf(1.25,k=>{D.G.position.y=y0-(y0+.6)*k*k;D.G.rotation.z=k*.5;D.G.rotation.x=k*.25;D.m.material.emissiveIntensity=.42*(1-k*.8)}).then(()=>{b.ruettel(.4);ring(b,V3(0,.1,0),D.f,8,.9);f(V3(0,.6,.6),90,"#b8a58a",4,{streu:3,dauer:1.1})});
      leute.forEach(h=>{h.danach=null;h.pose(sieger.includes(h.id)?"tanz":sieger.length?"tod":"idle",{einmal:!sieger.includes(h.id)&&!!sieger.length,neu:true,blende:.3})})},
    async neu(a){const alt=D,n=await drache(a);if(aktiv!==b){return}alt.weg();D=n;tot=0;b.nah=0;licht.value=0;glut.color.set(D.f);leute.forEach((h,i)=>{h.danach=null;h.pose("att",{tempo:.8+i*.07,neu:true})});b.lauf(.7,k=>{D.G.scale.setScalar(.5+.5*weich(k))});f(V3(0,D.y,0),60,D.f,4)},
    zu(){b.zu()}};
  b.start();return api;
}

/* ================= Midlane =================
   Echte Masse der Kluft in Metern (100 Spieleinheiten): d = Weg auf der Midlane ab Kartenmitte, p = seitlich */
const WEG=[[0,-15.6],[80,-1],[170,15.6],[280,33],[380,50.5],[430,57.2],[530,71],[580,77.4],[650,93],[700,97.5]];
export const strecke=pt=>{pt=klemm(pt,0,700);for(let i=1;i<WEG.length;i++)if(pt<=WEG[i][0]){const[a,x]=WEG[i-1],[c,y]=WEG[i];return x+(y-x)*(pt-a)/(c-a)}return WEG[WEG.length-1][1]};
export const ORTE=[[0,"an eurem Turm"],[60,"im Fluss"],[140,"am ersten Turm"],[250,"am zweiten Turm"],[350,"am Inhibitor-Turm"],[420,"am Inhibitor"],[500,"an den Nexus-Türmen"],[570,"am Nexus"],[640,"im gegnerischen Fountain"]];
export const ort=pt=>ORTE.filter(o=>pt>=o[0]).pop()[1];
const TUERME=[{pt:170,d:18.8,p:3.1},{pt:280,d:35.9,p:-2.4},{pt:380,d:53.3,p:-3.4},{pt:525,d:77,p:-5.2},{pt:535,d:77,p:4.6}];
function bodenBild(mid,A,B,C,D){
  const k=24,br=44,oben=114,c=document.createElement("canvas");c.width=br*k;c.height=152*k;const g=c.getContext("2d"),w=Math.SQRT1_2;g.fillStyle="#2b4024";g.fillRect(0,0,c.width,c.height);
  const lege=(img,x0,z1,gr=27.5)=>{g.setTransform(k*w,-k*w,k*w,k*w,((x0-z1)*w+br/2)*k,(oben-(x0+z1)*w)*k);g.drawImage(img,0,0,gr,gr);g.setTransform(1,0,0,1,0,0)};
  /* weicher Rand, damit die Ausschnitte ineinander laufen */
  const m=document.createElement("canvas");m.width=m.height=768;const h=m.getContext("2d");h.drawImage(mid,0,0,768,768);h.globalCompositeOperation="destination-in";const v=h.createRadialGradient(384,384,190,384,384,384);v.addColorStop(0,"#000");v.addColorStop(1,"rgba(0,0,0,0)");h.fillStyle=v;h.fillRect(0,0,768,768);
  for(const s of[-38,-27,-16,24,34])for(const q of[-15,15,0]){lege(m,-12.35+(s+q)*w,13.4+(s-q)*w)}
  lege(C,15.15,40.9);lege(A,15.15,68.4);lege(D,42.65,40.9);lege(B,42.65,68.4);
  for(const[s,q]of[[21,-13],[21,13],[14,0]])lege(m,-12.35+(s+q)*w,13.4+(s-q)*w);lege(mid,-12.35,13.4);for(const[s,q]of[[-19,0],[19.5,2],[0,-17],[0,17]])lege(m,-12.35+(s+q)*w,13.4+(s-q)*w);
  return{c,br,oben,lang:152};
}
export async function lane(host,{spieler,ich,start={}}){
  const p=await pack("kluft-lane.bin"),namen=["mid.jpg","base_a.jpg","base_b.jpg","base_c.jpg","base_d.jpg","blatt.png","mb.jpg","mr.jpg","turm.jpg","nexus.jpg","inhib.jpg","turmb.jpg"],B=Object.fromEntries((await Promise.all(namen.map(n=>bild(p,n)))).map((x,i)=>[namen[i],x]));if(!host.isConnected)return null;
  const b=buehne(host),{S,K}=b,z=zufall("lane");S.background=new T.Color("#16374c");S.fog=new T.Fog("#16374c",26,74);
  S.add(new T.HemisphereLight("#cfe6ff","#3a5230",1.75));const so=new T.DirectionalLight("#ffe6b8",2);so.position.set(-6,14,6);S.add(so);
  const bb=bodenBild(B["mid.jpg"],B["base_a.jpg"],B["base_b.jpg"],B["base_c.jpg"],B["base_d.jpg"]),bt=new T.CanvasTexture(bb.c);bt.colorSpace=T.SRGBColorSpace;bt.anisotropy=8;
  const bo=new T.Mesh(new T.PlaneGeometry(bb.br,bb.lang),new T.MeshLambertMaterial({map:bt}));bo.material.color.setScalar(1.75);bo.rotation.x=-Math.PI/2;bo.position.z=-(bb.oben-bb.lang/2);S.add(bo);
  const aus=new T.Mesh(new T.PlaneGeometry(260,300),new T.MeshLambertMaterial({color:"#15291c"}));aus.rotation.x=-Math.PI/2;aus.position.set(0,-.08,-40);S.add(aus);
  const fluss=wasser(b,70,11);fluss.rotation.z=.12;fluss.position.z=.4;
  const baum=[],fels=[];for(let d=-34;d<112;d+=2.1)for(const s of[-1,1]){const base=d>42;if(Math.abs(d)<7)continue;const r=(base?17:10)+z()*2.2;if(!base||z()<.5)baum.push([s*(r+z()*2),-d,.85+z()*.6]);if(z()<.75)baum.push([s*(r+4.5+z()*6),-d,1+z()*.7]);if(z()<(base?.3:.6))fels.push([s*(r-1.7+z()),-d,.55+z()*.7,1.1+z()])}wald(b,B["blatt.png"],baum);felsen(b,fels,"#6d7780");
  const f=funken(b,700),staubf="#8f7c5c";
  const teil=(n,t,skala,ohne)=>{const g=skn(p(n+".skn"),ohne),x=tex(B[t+".jpg"]),m=new T.MeshLambertMaterial({map:x,side:2,emissive:"#ffffff",emissiveMap:x,emissiveIntensity:.3});return()=>{const o=new T.Mesh(g,m);o.scale.set(-skala,skala,skala);return o}};
  const turmR=teil("turm","turm",.01),turmB=teil("turm","turmb",.01),nex=teil("nexus","nexus",.01,/destroy/i),inh=teil("inhib","inhib",.01,/destroy/i),mr=teil("mr","mr",.0125),mb=teil("mb","mb",.0125);
  const setze=(m,p,d,dreh=0)=>{const G=new T.Group();G.add(m);G.position.set(p,0,-d);G.rotation.y=dreh;S.add(G);return G};
  const tuerme=TUERME.map(t=>{const G=setze(turmR(),t.p,t.d),l=glanz("#ff4a3a",2.6,.7);l.position.set(0,8.4,0);G.add(l,schatten(5));return{...t,G,l,da:true}});const eigen=setze(turmB(),-4.2,-19,Math.PI),el=glanz("#4aa8ff",2.6,.7);el.position.y=8.4;eigen.add(el);
  const inhib=setze(inh(),-.5,60.4),nexus=setze(nex(),1.2,80.6);const ng=glanz("#ff5a4a",7,.55);ng.position.y=3.4;nexus.add(ng);const ig=glanz("#ff6a5a",4,.5);ig.position.y=2;inhib.add(ig);
  /* Fountain: Plattform und Laser */
  const fo=new T.Group();fo.position.set(0,0,-98);const pl=new T.Mesh(new T.CylinderGeometry(6,6.6,.5,40),new T.MeshLambertMaterial({color:"#59453f"}));fo.add(pl);for(const[r,h]of[[5.2,.28],[3.4,.3]]){const q=new T.Mesh(new T.TorusGeometry(r,.09,8,60),new T.MeshBasicMaterial({color:"#ff5040"}));q.rotation.x=Math.PI/2;q.position.y=h;fo.add(q)}
  const kri=new T.Mesh(new T.OctahedronGeometry(1.1,0),new T.MeshBasicMaterial({color:"#ff7a63"}));kri.scale.y=1.9;kri.position.set(0,6.4,-4);fo.add(kri);const saeule=new T.Mesh(new T.CylinderGeometry(.5,1.1,4.4,8),new T.MeshLambertMaterial({color:"#6b5a55",flatShading:true}));saeule.position.set(0,2.2,-4);fo.add(saeule);const kg=glanz("#ff4030",6,.8);kg.position.copy(kri.position);fo.add(kg);S.add(fo);
  const laser=new T.Mesh(new T.CylinderGeometry(.13,.13,1,8,1,true),new T.MeshBasicMaterial({color:"#ff6a50",transparent:true,blending:T.AdditiveBlending,depthWrite:false}));laser.visible=false;S.add(laser);
  /* Vasallen: rote in Wellen entlang der Lane, blaue laufen mit */
  const rot=[],blau=[];const minion=(macht,x,d,liste,dreh)=>{const G=new T.Group(),m=macht();G.add(m,schatten(1.1));G.position.set(x,0,-d);G.rotation.y=dreh;S.add(G);liste.push({G,m,x,d,o:z()*9,da:true})};
  for(const[d,n]of[[-11.5,6],[-3,5],[8,6],[25,6],[42,6],[66,6]])for(let i=0;i<n;i++)minion(mr,(i%3-1)*1.35+(z()-.5)*.5,d+Math.floor(i/3)*1.5+(z()-.5)*.5,rot,0);
  for(let i=0;i<5;i++)minion(mb,(i-2)*1.2,-17.6-(i%2)*1.1,blau,Math.PI);
  const leute=await Promise.all(spieler.map((s,i)=>held(b,s,i,s.id===ich)));if(aktiv!==b)return null;
  const mitte=(leute.length-1)/2,ander=leute.filter(h=>!h.ich);leute.forEach(h=>{const i=ander.indexOf(h),n=Math.min(8,ander.length);h.x=h.ich?0:(i%2?1:-1)*(1.5+Math.floor((i%8)/2)*1.25);h.hinten=h.ich?0:Math.floor(i/8)*1.6;h.pt=start[h.id]||0;h.d=strecke(h.pt)-h.hinten;h.G.position.set(h.x,0,-h.d);h.G.rotation.y=Math.PI;h.tempo=0});
  let me=leute.find(h=>h.ich)||leute[0],zt=0,ziel=null,kd=me.d,kreis=0,hoehe=0,schluss=false,klang=()=>{};
  const fall=(t,leise)=>{if(!t.da)return;t.da=false;t.l.visible=false;if(leise){t.G.position.y=-9.6;t.G.rotation.z=.1;return}klang("turm");b.ruettel(.45);f(V3(t.p,3,-t.d),90,"#ffb066",6,{streu:3,dauer:1.2});f(V3(t.p,.6,-t.d),70,staubf,5,{streu:4,dauer:1.5,schwer:1});const s=t.p>0?-1:1;b.lauf(1.5,k=>{t.G.position.y=-9.6*k*k;t.G.position.x=t.p+Math.sin(k*60)*.08*(1-k);t.G.rotation.z=s*k*.16})};
  const bumm=(G,farbe,r)=>{if(G.userData.weg)return;G.userData.weg=true;b.ruettel(.7);const o=V3(G.position.x,2.6,G.position.z);f(o,220,farbe,9,{streu:2,dauer:1.6});f(o,80,"#ffffff",6,{dauer:.7});for(let i=0;i<3;i++)setTimeout(()=>ring(b,V3(o.x,.2+i*.8,o.z),farbe,r+i*2,1),i*140);const g=glanz(farbe,1,1);g.position.copy(o);S.add(g);b.lauf(1.1,k=>{g.scale.setScalar(4+r*3*k);g.material.opacity=1-k;G.position.y=-6*k*k;G.rotation.y+=.02}).then(()=>{S.remove(g);G.visible=false})};
  const weg=(m,wer)=>{if(!m.da)return;m.da=false;klang("minion");const s=(m.x-wer.x||Math.random()-.5)>0?1:-1,x0=m.G.position.x,q0=m.G.position.z,h=2.2+Math.random()*2.4;f(V3(x0,.8,q0),7,"#ffd08a",3.4);b.lauf(.9,k=>{m.G.position.set(x0+s*k*(3+h),h*4*k*(1-k),q0-k*3);m.G.rotation.set(k*9*s,k*5,k*7);m.G.scale.setScalar(1-k*k*.7)}).then(()=>{m.G.visible=false})};
  /* was schon hinter den Leuten liegt, ist beim Neuaufbau schon weg */
  const vorn0=Math.max(...leute.map(h=>h.pt));tuerme.forEach(t=>{if(vorn0>=t.pt+8)fall(t,true)});if(vorn0>=440){inhib.visible=false;inhib.userData.weg=true}rot.forEach(m=>{if(leute.some(h=>h.d>m.d+.5)){m.da=false;m.G.visible=false}});
  const sicht=()=>{const hoch=b.breit<.85;K.fov=hoch?50:40;b.zr=hoch?11:9.6;b.hh=hoch?6.9:5.8;K.updateProjectionMatrix()};b.gross=sicht;sicht();
  const w=V3(),blick=V3();
  b.tun.add(dt=>{zt+=dt;
    for(const h of leute){if(!h.lauf)continue;const L=h.lauf;L.t+=dt;const k=klemm((L.t-L.w)/L.T);if(k>0&&h.clip!=="run"){h.pose("run",{tempo:1.1})}const e=k<.5?2*k*k:1-(2-2*k)**2/2;h.d=L.a+(L.b-L.a)*e;
      if(k>0&&k<1){if(Math.random()<dt*22)f(V3(h.x,.15,-h.d+.3),2,staubf,1.2,{schwer:1,dauer:.6});rot.forEach(m=>{if(m.da&&h.d>m.d-1&&Math.abs(m.G.position.x-h.x)<2.1)weg(m,h)});tuerme.forEach(t=>{if(t.da&&h.d>t.d-2.2)fall(t)});if(h.d>58.2)bummInhib()}
      if(k>=1){h.lauf=null;const n=h.nach;h.nach=null;h.pose(n||(rot.some(m=>m.da&&Math.abs(m.d-h.d)<4)?"att":"idle"));L.ok()}}
    for(const m of rot)if(m.da){const g=m.G,nahe=leute.some(h=>Math.abs(h.d-m.d)<5);g.position.y=Math.abs(Math.sin(zt*(nahe?6:3.4)+m.o))*.13;g.rotation.z=Math.sin(zt*3+m.o)*.07;g.rotation.x=nahe?Math.sin(zt*6+m.o)*.16:0}
    const bd=Math.max(...leute.map(h=>h.d));blau.forEach((m,i)=>{const zi=Math.min(76,me.d)-1.9-(i%2)*1.1,v=zi-m.d;m.d+=klemm(v,-1,Math.max(0,v)*2.2)*Math.min(1,dt*(v>9?3:1.4));m.G.position.set(m.x*1.25+(m.x>0?.7:-.7),Math.abs(Math.sin(zt*(v>.4?10:3.2)+m.o))*.16,-m.d);m.G.rotation.z=Math.sin(zt*4+m.o)*.08});
    tuerme.forEach(t=>{t.l.material.opacity=.45+.3*Math.sin(zt*3+t.d)});ng.material.opacity=.4+.2*Math.sin(zt*2.2);kri.rotation.y+=dt;kri.position.y=6.4+Math.sin(zt*1.7)*.25;
    /* Fountain wehrt sich */
    const opf=leute.filter(h=>h.d>90).sort((a,c)=>c.d-a.d)[0];laser.visible=!!opf&&!schlussNexus;if(laser.visible){fo.updateMatrixWorld();const a=kri.getWorldPosition(V3()),e=V3(opf.x,1.3,-opf.d),l=a.distanceTo(e);laser.position.copy(a).lerp(e,.5);laser.scale.set(1+Math.sin(zt*40)*.4,l,1+Math.sin(zt*40)*.4);laser.quaternion.setFromUnitVectors(V3(0,1,0),e.clone().sub(a).normalize());if(Math.random()<dt*30)f(e,3,"#ff7050",3)}
    const rennt=!!me.lauf;kd+=(me.d-kd)*Math.min(1,dt*(rennt?6:3.2));hoehe+=((rennt?1:0)-hoehe)*Math.min(1,dt*2);if(schluss)kreis+=dt*.32;
    const r=b.zr-(schluss?1:0)+hoehe*1.1,wi=schluss?(me.d>78?Math.PI:0)+Math.sin(kreis)*.7:Math.sin(zt*.23)*.07;K.position.set(me.x+Math.sin(wi)*r,b.hh+hoehe*.5+Math.sin(zt*.8)*.05-(schluss?1.2:0),-kd+Math.cos(wi)*r);blick.set(me.x*.6,1.7,-kd-(schluss?me.d>78?-3:1:3.4+hoehe*2));K.lookAt(blick)});
  let schlussNexus=false;const bummInhib=()=>{if(!inhib.userData.weg){klang("turm");bumm(inhib,"#ff7a63",4)}};
  const api={b,klang(k){klang=k},leute,
    /* pts: id -> Punkte. Null Punkte in der Runde: der Champ faellt um und steht wieder auf */
    renne(pts){return Promise.all(leute.map((h,i)=>new Promise(ok=>{const n=pts[h.id]??h.pt;if(n<=h.pt){h.pt=n;if(n>=0){h.pose("tod",{einmal:true,neu:true,tempo:1.5});setTimeout(()=>{if(h.clip==="tod")h.pose("idle",{blende:.5})},2600)}return ok()}const a=h.d,z=strecke(n)-h.hinten,weit=z-a;h.pt=n;h.lauf={a,b:z,t:0,w:h.ich?.15:.1+Math.random()*.35,T:ruhig()?.05:klemm(.9+weit*.105,1.1,3.3),ok}})))},
    setze(pts){leute.forEach(h=>{const n=pts[h.id];if(n===undefined)return;h.pt=n;if(!h.lauf)h.d=strecke(n)-h.hinten,h.G.position.z=-h.d})},
    ende(sieger=[]){schluss=true;me=leute.find(h=>h.ich&&sieger.includes(h.id))||leute.find(h=>sieger.includes(h.id))||me;const top=Math.max(...leute.map(h=>h.pt));if(top>=570)setTimeout(()=>{if(aktiv!==b)return;schlussNexus=true;klang("nexus");bumm(nexus,"#ff6a4a",9);setTimeout(()=>aktiv===b&&f(V3(1.2,5,-80.6),140,"#ffd66b",8,{dauer:2}),500)},900);leute.forEach(h=>{const g=sieger.includes(h.id);h.nach=g?"tanz":"idle";if(!h.lauf){h.pose(h.nach,{neu:true,blende:.3})}h.G.rotation.y=g?0:Math.PI})},
    zu(){b.zu()}};
  b.tun.add(()=>leute.forEach(h=>{h.G.position.z=-h.d;h.G.position.x=h.x;/* wer direkt vor der Kamera steht, verdeckt sonst alles */h.G.visible=h===me||K.position.z-h.G.position.z>5.5||K.position.z<h.G.position.z&&schluss&&h.G.position.distanceTo(K.position)>6}));
  b.start();return api;
}
/* ================= Hook-Duell =================
   Zwei Ufer, dazwischen der Fluss mit den Minions. Die Regeln stehen in v28.js, hier wird nur gezeigt. seite: 1 = Blick vom blauen Ufer, -1 = vom roten */
export async function haken(host,{spieler,ich,seite=1}){
  const p=await pack("kluft-lane.bin"),[mid,blatt,tb,tr]=await Promise.all(["mid.jpg","blatt.png","mb.jpg","mr.jpg"].map(n=>bild(p,n)));if(!host.isConnected)return null;
  const b=buehne(host),{S,K}=b,z=zufall("haken");S.background=new T.Color("#102c3c");S.fog=new T.Fog("#102c3c",30,58);
  S.add(new T.HemisphereLight("#cfe6ff","#33502f",1.9));const so=new T.DirectionalLight("#ffe6b8",2.1);so.position.set(-6*seite,14,7*seite);S.add(so);
  const D=new T.Group(),bo=new T.Mesh(new T.PlaneGeometry(27.5,27.5),new T.MeshLambertMaterial({map:(t=>{t.repeat.y=-1;t.offset.y=1;return t})(tex(mid,{wrapT:T.RepeatWrapping}))}));bo.material.color.setScalar(1.8);bo.rotation.x=-Math.PI/2;bo.position.set(1.4,0,-.35);D.add(bo);D.rotation.y=Math.PI/4;D.scale.setScalar(1.25);S.add(D);
  const aus=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshLambertMaterial({color:"#1c3622"}));aus.rotation.x=-Math.PI/2;aus.position.y=-.08;S.add(aus);
  const fl=wasser(b,60,4.6);fl.position.y=.07;
  const baum=[],fels=[];for(let q=-13;q<=13;q+=1.9)for(const s of[-1,1]){if(Math.abs(q)>2.6){baum.push([s*(11.6+z()*1.6),q,.8+z()*.45]);baum.push([s*(15+z()*3),q+z(),1+z()*.6])}fels.push([s*(10.2+z()*.7),q,.5+z()*.5,1+z()*.7])}for(let x=-15;x<=15;x+=2.4)baum.push([x,-seite*(13+z()*2.5),1+z()*.6]);wald(b,blatt,baum);felsen(b,fels,"#6d7780");
  const f=funken(b,500),leute=new Map(),minis=[],G1=new T.CylinderGeometry(.1,.1,1,6),kette=new T.MeshLambertMaterial({color:"#c9a44a",emissive:"#5b431a"});
  /* Laufgrenze an beiden Ufern */
  for(const s of[-1,1]){const m=new T.Mesh(new T.PlaneGeometry(20,.09),new T.MeshBasicMaterial({color:s===seite?"#6fb4ff":"#ff7a6a",transparent:true,opacity:.6,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(0,.09,s*2.35);S.add(m)}
  (await Promise.all(spieler.map((s,i)=>held(b,{...s,champ:"blitzcrank"},i,s.id===ich)))).forEach(h=>{h.G.scale.setScalar(1.7);h.kb.scale.setScalar(.66);h.sch.scale.set(1.5,.42,1);leute.set(h.id,h)});if(aktiv!==b)return null;
  const mini=(n,t)=>{const g=skn(p(n+".skn")),x=tex(t),m=new T.MeshLambertMaterial({map:x,side:2,emissive:"#ffffff",emissiveMap:x,emissiveIntensity:.35});return()=>{const o=new T.Mesh(g,m);o.scale.set(-.0115,.0115,.0115);return o}},bau=[mini("mb",tb),mini("mr",tr)];
  const pfeil=new T.Group(),pm=new T.MeshBasicMaterial({color:"#8fd0ff",transparent:true,opacity:.32,depthWrite:false}),pl=new T.Mesh(new T.PlaneGeometry(.95,1),pm);pl.rotation.x=-Math.PI/2;pfeil.add(pl);pfeil.position.y=.12;pfeil.visible=false;S.add(pfeil);
  const klick=new T.Mesh(new T.RingGeometry(.3,.42,28),new T.MeshBasicMaterial({color:"#7dff9a",transparent:true,opacity:0,depthWrite:false}));klick.rotation.x=-Math.PI/2;klick.position.y=.13;S.add(klick);
  let wackel=0;b.gross=()=>{const h=b.breit<.95;K.fov=h?54:40;b.ho=h?22:17.5;b.we=h?14:14.5;K.updateProjectionMatrix()};b.gross();
  b.tun.add(dt=>{wackel+=dt;K.position.set(Math.sin(wackel*.3)*.2,b.ho,seite*b.we);K.lookAt(0,0,seite*.9)});
  const strahl=new T.Raycaster(),eben=new T.Plane(new T.Vector3(0,1,0),0),v=V3();
  const api={b,
    punkt(x,y){const r=R.domElement.getBoundingClientRect();strahl.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),K);return strahl.ray.intersectPlane(eben,v)?{x:v.x,z:v.z}:null},
    held(id,x,q,dreh,pose){const h=leute.get(id);if(!h)return;h.G.position.set(x,0,q);let d=dreh-h.G.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));h.G.rotation.y+=d*.35;if(pose&&!h.fest)h.pose(pose)},
    pose(id,n,o={}){const h=leute.get(id);if(!h)return;h.fest=!!o.fest;h.danach=null;h.pose(n,{neu:true,...o});if(o.einmal&&!o.fest){h.fest=true;h.danach=()=>{h.fest=false}}},
    frei(){leute.forEach(h=>{h.fest=false;h.danach=null;h.G.position.y=0;h.pose("idle",{neu:true})})},
    minions(l){while(minis.length<l.length){const k=l[minis.length].rot?1:0,G=new T.Group();G.add(bau[k](),schatten(1.1));S.add(G);minis.push(G)}minis.forEach((G,i)=>{const m=l[i];G.visible=!!m;if(m){G.position.set(m.x,Math.abs(Math.sin(wackel*7+i))*.07,m.z);G.rotation.y=m.rot?Math.PI/2:-Math.PI/2}})},
    /* Faust an der Kette */
    faust(){const G=new T.Group(),k=new T.Mesh(new T.IcosahedronGeometry(.36,0),new T.MeshLambertMaterial({color:"#e0b04a",emissive:"#7a4d10",flatShading:true})),g=glanz("#ffd36b",1.7,.7),gl=[];for(let i=0;i<3;i++){const c=new T.Mesh(new T.ConeGeometry(.13,.5,5),k.material);c.position.set((i-1)*.27,0,.36);c.rotation.x=Math.PI/2;k.add(c)}G.add(k,g);const ch=new T.Mesh(G1,kette);S.add(G,ch);let t=0;
      return{set(x0,z0,x1,z1){const dx=x1-x0,dz=z1-z0,l=Math.max(.01,Math.hypot(dx,dz));G.position.set(x1,1.15,z1);G.rotation.y=Math.atan2(dx,dz);ch.position.set((x0+x1)/2,1.15,(z0+z1)/2);ch.scale.set(1,l,1);ch.rotation.set(Math.PI/2,0,-Math.atan2(dx,dz),"YXZ");ch.rotation.order="YXZ";ch.rotation.set(Math.PI/2,Math.atan2(dx,dz),0);if(++t%3===0)f(G.position,2,"#ffd36b",1.2,{schwer:1,dauer:.35})},weg(){S.remove(G,ch);k.geometry.dispose();k.material.dispose();g.material.dispose()}}},
    ziel(x0,z0,x1,z1){pfeil.visible=x0!==null;if(x0===null)return;const l=Math.hypot(x1-x0,z1-z0)||.01;pfeil.position.set((x0+x1)/2,.12,(z0+z1)/2);pfeil.rotation.y=Math.atan2(x1-x0,z1-z0);pl.scale.set(1,l,1)},
    klick(x,q){klick.position.set(x,.13,q);b.lauf(.35,k=>{klick.scale.setScalar(1.5-k);klick.material.opacity=.9*(1-k)})},
    treffer(x,q,farbe="#ffd36b",st=1){const o=V3(x,1.1,q);f(o,Math.round(46*st),farbe,5*st);if(st>.8){b.ruettel(.32);ring(b,V3(x,.12,q),farbe,2.6,.5)}},
    blitz(x0,z0,x1,z1){for(const[x,q]of[[x0,z0],[x1,z1]]){f(V3(x,1,q),40,"#ffe98a",4,{dauer:.5});ring(b,V3(x,.12,q),"#ffe98a",1.6,.4)}},
    zu(){b.zu()}};
  b.start();return api;
}
export{T};

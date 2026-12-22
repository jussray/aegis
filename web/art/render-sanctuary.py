"""Original Aegis 3D environment, generated offline using Blender 4.3.
Run blender -b -t 6 --python web/art/render-sanctuary.py -- OUTPUT.png 1440
No imported assets, external calls, trademarks, or model dependencies.
"""
import bpy, math, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
out=args[0] if args else "/tmp/aegis-sanctuary.png"
width=int(args[1]) if len(args)>1 else 1440
def material(name, color, metal=0, rough=.3, strength=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get("Principled BSDF"); p.inputs["Base Color"].default_value=(*color,1);p.inputs["Metallic"].default_value=metal;p.inputs["Roughness"].default_value=rough
 p.inputs["Emission Color"].default_value=(*color,1);p.inputs["Emission Strength"].default_value=strength
 return m
obsidian=material("Obsidian stone",(.018,.025,.032),.5,.21)
titanium=material("Brushed titanium",(.12,.17,.21),.85,.27)
black=material("Smoked graphite",(.009,.015,.025),.68,.25)
ice=material("Cryogenic white seam",(.42,.86,1),.12,.18,5)
blue=material("Atmospheric blue seam",(.03,.32,.53),.2,.22,2)
glass=material("Blue-black translucent glass",(.035,.13,.19),.68,.11)
glass.node_tree.nodes.get("Principled BSDF").inputs["Transmission Weight"].default_value=.18
def cube(name,loc,dim,mat,bevel=.035):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
 if bevel: mod=o.modifiers.new("Machined bevel","BEVEL");mod.width=bevel;mod.segments=3;m=o.modifiers.new("Weighted surface normals","WEIGHTED_NORMAL")
 return o
def rod(name,a,b,thickness,mat,depth=None):
 a,b=Vector(a),Vector(b);v=b-a;o=cube(name,(a+b)/2,(thickness,depth or thickness,v.length),mat,min(thickness*.18,.05));o.rotation_euler=v.to_track_quat("Z","Y").to_euler();return o
def area(name,loc,target,power,color,size=5):
 d=bpy.data.lights.new(name,"AREA");d.energy=power;d.color=color;d.shape="DISK";d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler();return o
# Aegis Greek sanctuary: open colonnade, marble, bronze, moonlit temple.
marble=material("Ancient veined marble",(.30,.32,.34),.06,.33)
n=marble.node_tree.nodes; links=marble.node_tree.links
noise=n.new("ShaderNodeTexNoise");noise.inputs["Scale"].default_value=5;noise.inputs["Detail"].default_value=5;noise.inputs["Roughness"].default_value=.75
ramp=n.new("ShaderNodeValToRGB");ramp.color_ramp.elements[0].position=.25;ramp.color_ramp.elements[0].color=(.065,.078,.10,1);ramp.color_ramp.elements[1].position=.72;ramp.color_ramp.elements[1].color=(.55,.57,.59,1)
links.new(noise.outputs["Fac"],ramp.inputs["Fac"]);links.new(ramp.outputs["Color"],n.get("Principled BSDF").inputs["Base Color"])
bronze=material("Aged bronze",(.24,.12,.045),.8,.28)
gold=material("Burnished gold",(.64,.32,.08),.7,.24)
warm=material("Amber torch glass",(.95,.32,.055),.05,.2,3.8)
moon=material("Textured lunar regolith",(.37,.43,.50),0,.88,.72)
mn=moon.node_tree.nodes;ml=moon.node_tree.links
mnoise=mn.new("ShaderNodeTexNoise");mnoise.inputs["Scale"].default_value=7;mnoise.inputs["Detail"].default_value=6;mnoise.inputs["Roughness"].default_value=.8
mr=mn.new("ShaderNodeValToRGB");mr.color_ramp.elements[0].position=.20;mr.color_ramp.elements[0].color=(.17,.21,.26,1);mr.color_ramp.elements[1].position=.83;mr.color_ramp.elements[1].color=(.73,.78,.84,1)
ml.new(mnoise.outputs["Fac"],mr.inputs["Fac"]); ml.new(mr.outputs["Color"],mn.get("Principled BSDF").inputs["Base Color"]);ml.new(mr.outputs["Color"],mn.get("Principled BSDF").inputs["Emission Color"])
def cylinder(name,loc,radius,depth,mat,verts=64):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=radius,depth=depth,location=loc);o=bpy.context.object;o.name=name;o.data.materials.append(mat)
 mod=o.modifiers.new("Weathered edge","BEVEL");mod.width=.045;mod.segments=3;o.modifiers.new("Normals","WEIGHTED_NORMAL");return o
def fluted(name,x,y,height=8.7):
 # 20 precisely shaped concave grooves, subtly tapering stone shaft.
 rings=[];faces=[];count=160;levels=20
 for i in range(levels+1):
  z=.8+height*i/levels;r=.68-.11*i/levels
  for j in range(count):
   angle=2*math.pi*j/count;radius=r-.078*(.5+.5*math.cos(20*angle))**3
   rings.append((x+radius*math.cos(angle),y+radius*math.sin(angle),z))
 for i in range(levels):
  for j in range(count):
   k=i*count+j;l=i*count+(j+1)%count;faces.append((k,l,l+count,k+count))
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(rings,[],faces);mesh.update();o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o);o.data.materials.append(marble)
 for poly in o.data.polygons:poly.use_smooth=True
 for rad,z,depth,mat in [(.94,.2,.4,marble),(.83,.51,.25,marble),(.72,.79,.21,bronze),(.65,height+.95,.28,marble),(.81,height+1.18,.20,marble),(.9,height+1.42,.22,bronze)]:
  cylinder("Doric molding",(x,y,z),rad,depth,mat)
 cube("Doric abacus",(x,y,height+1.63),(1.92,1.92,.37),marble,.06)
# Marble flagstone forecourt with individual seams, raised temple plinth.
cube("Stone foundation",(0,5,-.3),(30,54,.55),marble,.08)
for ix in range(-6,7):
 for iy in range(-7,13):
  cube("Weathered marble slab",(ix*2.15,iy*2.15,.015),(2.11,2.11,.075),marble,.018)
for nstep in range(4):
 cube("Temple steps",(0,14.2+nstep*.45,.12+nstep*.25),(18.7-nstep*.65,13-nstep*.5,.22+nstep*.18),marble,.05)
# Open rows: no artificial cyber walls. Massive Doric shafts and heavy classical entablature.
for side in (-1,1):
 for y in [-9,-1,7,15,23]:
  x=side*7.8;fluted("Fluted Doric shaft",x,y)
  if y in [-1,7,15]:
   cube("Bronze brazier plinth",(side*5.7,y,.65),(1.1,1.1,1.3),marble,.07)
   cylinder("Bronze foot",(side*5.7,y,1.44),.48,.25,bronze)
   cylinder("Brazier ember",(side*5.7,y,1.6),.35,.16,warm)
   area("Brazier glow",(side*5.7,y,1.9),(0,y+1,3),650,(1,.38,.12),1.3)
 cube("Side entablature",(side*7.8,7,10.9),(2.2,36,1.0),marble,.05)
 cube("Bronze cornice",(side*7.8,7,11.45),(2.48,36,.16),bronze,.03)
 for y in range(-9,24,2):
  cube("Carved frieze triglyph",(side*6.68,y,10.91),(.17,.78,.64),bronze,.02)
# Distant Greek temple facade, pediment and triangular tympanum.
for x in (-7.2,-4.8,4.8,7.2):fluted("Sanctuary facade shaft",x,18,8.9)
cube("Temple architrave",(0,18,11.05),(18,2.05,1.0),marble,.08)
cube("Temple frieze",(0,17.75,11.69),(18.5,2.3,.5),bronze,.035)
for x in range(-8,9):
 cube("Triglyph relief",(x,16.56,11.69),(.38,.14,.40),gold,.018)
verts=[(-9.4,16.9,12.0),(9.4,16.9,12.0),(0,16.9,15.75),(-9.4,18.8,12.0),(9.4,18.8,12.0),(0,18.8,15.75)]
mesh=bpy.data.meshes.new("Temple pediment");mesh.from_pydata(verts,[],[(0,1,2),(3,5,4),(0,3,4,1),(0,2,5,3),(1,4,5,2)]);mesh.update();o=bpy.data.objects.new("Carved marble pediment",mesh);scene.collection.objects.link(o);o.data.materials.append(marble)
rod("Bronze pediment cornice",(-9.6,16.7,12.15),(0,16.7,15.97),.24,bronze,.4);rod("Bronze pediment cornice",(0,16.7,15.97),(9.6,16.7,12.15),.24,bronze,.4)
# A monumental bronze-glass portal nested inside temple doorway. No giant emblem.
for index,(scale,y,thick) in enumerate([(1,17.5,.34),(.88,18.2,.22),(.77,18.9,.16)]):
 points=[(0,9.2),(3.35,8.1),(2.9,3.3),(0,1.5),(-2.9,3.3),(-3.35,8.1),(0,9.2)]
 for (ax,az),(bx,bz) in zip(points,points[1:]):
  a=(ax*scale,y,az*scale+.5);b=(bx*scale,y,bz*scale+.5)
  rod("Bronze portal frame",a,b,thick,bronze,thick*1.6)
  rod("Luminous glass edge",(a[0],y-.24,a[2]),(b[0],y-.24,b[2]),.045,ice if index==0 else blue)
cube("Portal dark glass",(0,20.8,5),(5.7,.3,8.1),glass,.1)
cube("Temple rear enclosure",(0,24,6),(18,.8,12),black,.06)
area("Portal moon halo",(0,18.7,8),(0,6,2),1800,(.17,.62,1),6)
area("Moonlit marble",(0,11,15),(0,0,1),2200,(.42,.65,1),10)
area("Rim moonlight",(4,27,15),(0,0,3),3000,(.25,.49,.9),8)
area("Soft storm reflection",(0,-4,13),(0,3,2),850,(.42,.6,.9),8)
area("Warm architectural wash",(0,14,6),(0,16,12),450,(1,.53,.2),5)
# Storm sky, dramatic moon off axis; original procedural distant cloud layer.
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=2.7,location=(-7,48,27));bpy.context.object.data.materials.append(moon)
# Principled volume: low haze in the hall, illuminated by physical light.
fog=bpy.data.materials.new("Atmospheric volumetric haze");fog.use_nodes=True
nodes=fog.node_tree.nodes;nodes.clear();v=nodes.new("ShaderNodeVolumePrincipled");v.inputs["Density"].default_value=.0014;v.inputs["Anisotropy"].default_value=.35;v.inputs["Color"].default_value=(.53,.73,.94,1);outnode=nodes.new("ShaderNodeOutputMaterial");fog.node_tree.links.new(v.outputs["Volume"],outnode.inputs["Volume"])
cube("Haze field",(0,3,6),(22,51,12),fog,0)
world=bpy.data.worlds.new("Black night");world.use_nodes=True;world.node_tree.nodes["Background"].inputs[0].default_value=(.008,.017,.035,1);world.node_tree.nodes["Background"].inputs[1].default_value=.12;scene.world=world
# Broad procedural storm-sky bands, no downloaded textures.
wn=world.node_tree.nodes;wl=world.node_tree.links;coords=wn.new("ShaderNodeTexCoord");noise=wn.new("ShaderNodeTexNoise");noise.inputs["Scale"].default_value=5;noise.inputs["Detail"].default_value=3;noise.inputs["Roughness"].default_value=.75
wr=wn.new("ShaderNodeValToRGB");wr.color_ramp.elements[0].position=.24;wr.color_ramp.elements[0].color=(.001,.004,.010,1);wr.color_ramp.elements[1].position=.82;wr.color_ramp.elements[1].color=(.027,.048,.085,1)
wl.new(coords.outputs["Normal"],noise.inputs["Vector"]);wl.new(noise.outputs["Fac"],wr.inputs["Fac"]);wl.new(wr.outputs["Color"],wn["Background"].inputs["Color"]);wn["Background"].inputs["Strength"].default_value=.4
camera_data=bpy.data.cameras.new("Low architectural camera");camera=bpy.data.objects.new("Low architectural camera",camera_data);scene.collection.objects.link(camera);camera.location=(0,-22,2.75);camera.rotation_euler=(Vector((0,18,6.4))-camera.location).to_track_quat("-Z","Y").to_euler();camera_data.lens=23;scene.camera=camera
scene.render.engine="CYCLES";scene.cycles.device="CPU";scene.cycles.samples=128;scene.cycles.use_denoising=False;scene.cycles.max_bounces=7;scene.cycles.volume_bounces=1
scene.render.resolution_x=width;scene.render.resolution_y=width*9//16;scene.render.resolution_percentage=100
scene.view_settings.view_transform="AgX";scene.render.image_settings.file_format="PNG";scene.render.filepath=out
bpy.ops.render.render(write_still=True)

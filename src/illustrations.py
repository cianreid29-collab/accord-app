import bpy,math,sys,os
from mathutils import Vector
from math import *
b=bpy
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine="CYCLES"
S.cycles.samples=28
S.cycles.use_denoising=False
S.cycles.max_bounces=6
S.render.resolution_x=1040
S.render.resolution_y=564
S.render.resolution_percentage=100
S.render.film_transparent=True
S.render.image_settings.color_mode='RGBA'
S.view_settings.view_transform="AgX"
S.view_settings.look="AgX - Medium High Contrast"
S.world=b.data.worlds.new('dusk')
S.world.color=(.055,.087,.17)
def mat(name,c,metal=.38,rough=.22,emit=0,trans=.0):
 m=b.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF').inputs
 for k,v in [('Base Color',(*c,1)),('Roughness',rough),('Metallic',metal),('Coat Weight',.48),('Coat Roughness',.1),('Transmission Weight',trans),('Emission Color',(*c,1)),('Emission Strength',emit)]:p[k].default_value=v
 return m
def finish(o,m):
 o.data.materials.append(m)
 for p in o.data.polygons:p.use_smooth=True
 return o
def cube(pos,size,m,r=.045):
 b.ops.mesh.primitive_cube_add(size=1,location=pos)
 o=b.context.object;o.dimensions=size
 b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 mod=o.modifiers.new('edge','BEVEL');mod.width=r;mod.segments=6
 o.modifiers.new('normals','WEIGHTED_NORMAL')
 return finish(o,m)
def target(o,point=(0,0,0)):o.rotation_euler=(Vector(point)-o.location).to_track_quat('-Z','Y').to_euler()
def light(loc,col,power,dx,dy):
 b.ops.object.light_add(type='AREA',location=loc)
 o=b.context.object;target(o);o.data.energy=power;o.data.color=col;o.data.shape='RECTANGLE';o.data.size=dx;o.data.size_y=dy
def camera(pos,scale,point=(0,0,0)):
 b.ops.object.camera_add(location=pos)
 S.camera=b.context.object;target(S.camera,point);S.camera.data.type='ORTHO';S.camera.data.ortho_scale=scale
def save(f):
 S.render.filepath=os.path.abspath(f+'.png')
 b.ops.render.render(write_still=True)
if sys.argv[-1]=='piano':
 camera((5,-11,9.3),10,(0,0,.62))
 jade=mat('Jade',(.015,.87,.61),.3,.16,.48,.32)
 shell=mat('shell',(.015,.082,.107),.68,.16,0,.35)
 trim=mat('trim',(.028,.56,.47),.55,.18,.1)
 black=mat('onyx',(.009,.015,.029),.4,.17)
 ivory=mat('pearl',(.66,.84,.89),.17,.23)
 ray=mat('light',(.018,.83,.62),.1,.19,.85,.58)
 cube((0,.05,-.27),(6.12,2.29,.49),shell,.14)
 cube((0,.05,-.28),(6.13,2.30,.065),trim,.032)
 cube((0,.12,-.06),(6.07,2.14,.20),black,.07)
 for i in range(10):
  x=(i-4.5)*.57
  cube((x,-.12,.124),(.548,1.98,.33),jade if i in (1,4,8) else ivory,.049)
  if i not in (2,6,9):cube((x+.285,.29,.437),(.314,1.16,.325),black,.044)
 cube((0,.99,.127),(5.84,.32,.50),shell,.08)
 for x in [-2.94,2.94]:cube((x,.035,.071),(.21,2.30,.38),shell,.07)
 for x,h in [(1,1.4),(4,2.15),(8,1.55),(6,.8),(3,.54)]:
  z=.32 if x in (1,4,8) else 1.48
  cube(((x-4.5)*.57,-.16,z+h/2),(.235,.156,h),ray,.076)
  if x==8 or x==4:cube(((x-4.5)*.57,-.16,z+h+.45),(.235,.156,.52),ray,.076)
 light((-3,-3,8),(.65,.94,1),580,6,4)
 light((0,5,4),(.05,1,.6),720,5,1.6)
 light((6,0,2),(.2,.8,.99),370,3,.8)
 light((-4,-1,1),(.09,1,.7),100,1,2)
 light((3,-6,1),(.49,.65,1),185,5,1)
 save('piano')
else:
 camera((2.3,-13,2.9),9.35,(0,0,.13))
 purple=mat('Iris',(.40,.109,.89),.46,.14,.42,.29)
 rim=mat('pearl',(.76,.54,.99),.56,.14,.27,.25)
 def path(points,radii,m,width=.15):
  cr=b.data.curves.new('ribbon','CURVE');cr.dimensions='3D';cr.resolution_u=32;cr.bevel_depth=width;cr.bevel_resolution=6;cr.use_fill_caps=True
  q=cr.splines.new('BEZIER');q.bezier_points.add(len(points)-1)
  for i,p in enumerate(points):
   a=q.bezier_points[i];a.co=(p[0],p[2] if len(p)>2 else 0,p[1]);a.handle_left_type='AUTO';a.handle_right_type='AUTO';a.radius=radii[i] if radii else 1
  o=b.data.objects.new('curve',cr);S.collection.objects.link(o);cr.materials.append(m)
 def ball(x,y,z,r,m):
  b.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24, radius=r,location=(x,y,z))
  return finish(b.context.object,m)
 # treble clef
 path([(-.35,-1.7,-.02),(.05,-2.04),(.43,-1.82),(.36,-1.03),(.02,.66,.1),(-.13,1.84,.12),(.25,2.41,.03),(.47,1.89,-.04),(.22,1.26,-.1),(-.82,.22,-.1),(-.94,-.36),(-.61,-.95),(.08,-1.15),(.8,-.81,-.15),(.87,-.16,-.2),(.43,.23,-.24),(-.18,.11,-.24),(-.35,-.3,-.24),(.01,-.66,-.24)],[.55,.4,.49,.56,.56,.63,.54,1.02,1.35,1.37,.96,.62,.49,.84,1.4,1.44,1.27,.85,.10],purple)
 ball(-.30,-.02,-1.67,.215,purple)
 for side in (-1,1):
  x=side*2.35;z=side*.51-.23
  o=ball(x,0,z,1,rim);o.scale=(.385,.24,.254);o.rotation_euler[1]=-.43
  path([(x+.29,z+.08),(x+.29,z+1.35)],None,rim,.058)
  if side>0:path([(x+.29,z+1.35),(x+.71,z+.86),(x+.64,z+.48)],[1,.85,.04],rim,.128)
 light((-4,-4,6),(.92,.9,1),830,4,2)
 light((0,3,2),(.58,.24,1),870,4,1)
 light((5,-2,2),(.89,.46,1),760,1,4)
 light((-4,-1,-1),(.42,.51,1),370,1,3)
 light((0,-4,-4),(.81,.8,1),230,5,.65)
 save('treble')

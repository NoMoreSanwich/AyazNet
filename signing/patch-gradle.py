import re,sys,os
run=int(sys.argv[1])
p='android/app/build.gradle';s=open(p).read()
s=re.sub(r'versionCode \d+','versionCode %d'%(1000+run),s)
s=re.sub(r'versionName "[^"]*"','versionName "2.%d"'%run,s)
sc="""    signingConfigs {
        ayaznet {
            storeFile file('ayaznet.keystore')
            storePassword 'ayaznet123'
            keyAlias 'ayaznet'
            keyPassword 'ayaznet123'
        }
    }
"""
if 'signingConfigs' not in s:
    s=s.replace('    buildTypes {',sc+'    buildTypes {',1)
s=s.replace('buildTypes {\n','buildTypes {\n        debug { signingConfig signingConfigs.ayaznet }\n',1)
open(p,'w').write(s)
print(s)

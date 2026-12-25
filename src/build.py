#!/usr/bin/env python3
"""Builds ../index.html (the single-file app) from the files in src/."""
import os
here = os.path.dirname(os.path.abspath(__file__))
r = lambda n: open(os.path.join(here, n), encoding='utf-8').read()
html = r('index.template.html').replace('/*STYLE*/', r('style.css')).replace('/*ENGINE*/', r('engine.js') + '\n' + r('engine2.js') + '\n' + r('engine3.js') + '\n' + r('matengine.js') + '\n' + r('photogeo.js')).replace('/*UI*/', r('ui.js').replace('/*CALCULATOR*/', r('calc.js')).replace('/*GUIDE*/', r('guide.js')).replace('/*MATERIALS*/', r('materials.js')).replace('/*QUICK*/', r('quick.js') + '\n' + r('drawparse.js') + '\n' + r('drawings.js') + '\n' + r('ref.js') + '\n' + r('hub.js') + '\n' + r('library.js') + '\n' + r('gemini.js') + '\n' + r('onsite.js')))
open(os.path.join(here, '..', 'index.html'), 'w', encoding='utf-8').write(html)
print('index.html built,', len(html), 'bytes')

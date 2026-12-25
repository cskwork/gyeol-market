-- Which skin a skincare product is meant for, first in its product information. Every line says
-- only what the description already says. Matches frontend/src/demo/productNotes.ts.
INSERT INTO product_note (product_id, kind, position, label, body) VALUES
    (2, 'SPEC', 0, '어울리는 피부', '건조한 피부'),
    (3, 'SPEC', 0, '어울리는 피부', '예민하고 건조한 피부'),
    (4, 'SPEC', 0, '어울리는 피부', '번들거림이 신경 쓰이는 피부'),
    (4, 'SPEC', 4, '주요 성분', '티트리, 시카(병풀)'),
    (5, 'SPEC', 0, '어울리는 피부', '세안할 때 자극이 걱정되는 피부 (약산성)'),
    (6, 'SPEC', 0, '어울리는 피부', '푸석한 피부'),
    (13, 'SPEC', 0, '어울리는 피부', '세안이나 면도를 마친 남성 피부');

-- ============================================================================
-- AUDIT READ-ONLY: Supabase LIVE (project qxkgkbayxxaakkwtepss, production)
-- Ngay kiem tra: 2026-12-13
-- Muc dich: Tai lap MOI con so trong bao cao
--   docs/sprint2-deliverables/05_SUPABASE_LIVE_AUDIT_2026-12-13.md
--
-- File nay CHI gom cac cau lenh SELECT (doc du lieu). Khong co DDL/DML.
-- Cach chay (tu thu muc goc repo, dang link project):
--   supabase db query --remote --read-only --file scripts/audit_supabase_live.sql
-- (hoac thay --remote bang --linked tren CLI 3.6.0)
--
-- Quy uoc: moi khoi (block) la MOT cau lenh SELECT duy nhat, cach nhau boi
-- dong trong va chu thich -- de de doc ket qua theo tung muc.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- [01] Moi truong: thoi diem, phien ban Postgres, ten CSDL, user thuc thi
-- ----------------------------------------------------------------------------
select
    (now() at time zone 'UTC')            as thoi_diem_kiem_tra_utc,
    current_setting('server_version')     as phien_ban_postgres,
    current_database()                    as ten_csdl,
    current_user                          as user_thuc_thi;


-- ----------------------------------------------------------------------------
-- [02] Dem object trong schema public theo loai (r = bang, v = view, ...)
-- Ky vong: 27 bang (r) + 2 view (v) cua pgtap
-- ----------------------------------------------------------------------------
select
    c.relkind                              as loai_object,
    count(*)                               as so_luong
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'v', 'm', 'p', 'f')
group by c.relkind
order by c.relkind;


-- ----------------------------------------------------------------------------
-- [03] Danh sach bang public: ten | so cot | so dong CHINH XAC | RLS bat?
-- So dong dung query_to_xml de dem that (khong dua vao reltuples/uoc luong).
-- ----------------------------------------------------------------------------
select
    c.relname                                                                   as ten_bang,
    (select count(*)
       from information_schema.columns col
      where col.table_schema = 'public'
        and col.table_name   = c.relname)                                       as so_cot,
    (xpath('/row/c/text()',
           query_to_xml('select count(*) as c from public.' || quote_ident(c.relname),
                        false, true, '')))[1]::text                             as so_dong,
    c.relrowsecurity                                                            as rls_bat
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;


-- ----------------------------------------------------------------------------
-- [04] Tong so cot va tong so dong cua 27 bang public (kiem tra cheo muc [03])
-- ----------------------------------------------------------------------------
select
    sum(so_cot)                    as tong_so_cot,
    sum(so_dong::bigint)           as tong_so_dong
from (
    select
        (select count(*)
           from information_schema.columns col
          where col.table_schema = 'public'
            and col.table_name   = c.relname)                                   as so_cot,
        (xpath('/row/c/text()',
               query_to_xml('select count(*) as c from public.' || quote_ident(c.relname),
                            false, true, '')))[1]::text                         as so_dong
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
) t;


-- ----------------------------------------------------------------------------
-- [05] Cac VIEW trong public (khong phai bang nghiep vu) + nguon goc
-- Ky vong: tap_funky, pg_all_foreign_keys (do extension pgtap tao ra)
-- ----------------------------------------------------------------------------
select
    c.relname                                          as ten_view,
    (select count(*)
       from information_schema.columns col
      where col.table_schema = 'public'
        and col.table_name   = c.relname)              as so_cot,
    has_table_privilege('anon',          c.oid, 'SELECT') as anon_doc_duoc,
    has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_doc_duoc
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'v'
order by c.relname;


-- ----------------------------------------------------------------------------
-- [06] Ton kho ham: tong ham public | ham thuoc extension | ham ung dung
-- Ham ung dung = khong thuoc extension nao va khong co tien to tap_
-- Ky vong: 1164 tong | 1079 cua pgtap | 85 ham ung dung
-- ----------------------------------------------------------------------------
select
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public')                                                as tong_ham_public,
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       join pg_depend d on d.objid = p.oid and d.deptype = 'e'
      where n.nspname = 'public')                                                as ham_thuoc_extension,
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
      where n.nspname = 'public'
        and d.objid is null
        and p.proname not like 'tap_%')                                          as ham_ung_dung;


-- ----------------------------------------------------------------------------
-- [07] Phan loai 85 ham ung dung: trigger function vs ham goi duoc (callable)
-- Ky vong: 19 trigger + 66 callable
-- ----------------------------------------------------------------------------
select
    case when p.prorettype = 'pg_catalog.trigger'::regtype
         then 'trigger'
         else 'callable' end                        as loai_ham,
    count(*)                                        as so_luong
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
where n.nspname = 'public'
  and d.objid is null
  and p.proname not like 'tap_%'
group by 1
order by 1;


-- ----------------------------------------------------------------------------
-- [08] Danh sach day du 85 ham ung dung: ten(dinh danh) | volatile | secdef |
--      anon exec | authenticated exec
-- ----------------------------------------------------------------------------
select
    p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'  as chu_ky_ham,
    p.provolatile::text                                                    as do_bat_bien,
    p.prosecdef                                                            as security_definer,
    has_function_privilege('anon',          p.oid, 'EXECUTE')              as anon_exec,
    has_function_privilege('authenticated', p.oid, 'EXECUTE')              as authenticated_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
where n.nspname = 'public'
  and d.objid is null
  and p.proname not like 'tap_%'
order by p.proname;


-- ----------------------------------------------------------------------------
-- [09] So ham callable (khong phai trigger) ma anon co the EXECUTE qua API
-- Ky vong: 9 / 66  -> be mat API that su nho
-- ----------------------------------------------------------------------------
select
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
      where n.nspname = 'public'
        and d.objid is null
        and p.proname not like 'tap_%'
        and p.prorettype <> 'pg_catalog.trigger'::regtype
        and has_function_privilege('anon', p.oid, 'EXECUTE'))                  as so_callable_anon_exec,
    (select count(*)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
      where n.nspname = 'public'
        and d.objid is null
        and p.proname not like 'tap_%'
        and p.prorettype <> 'pg_catalog.trigger'::regtype)                     as tong_callable;


-- ----------------------------------------------------------------------------
-- [10] Danh sach cu the 9 ham callable ma anon duoc EXECUTE
-- ----------------------------------------------------------------------------
select
    p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'  as ham_anon_goi_duoc
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
where n.nspname = 'public'
  and d.objid is null
  and p.proname not like 'tap_%'
  and p.prorettype <> 'pg_catalog.trigger'::regtype
  and has_function_privilege('anon', p.oid, 'EXECUTE')
order by p.proname;


-- ----------------------------------------------------------------------------
-- [11] RUI RO: so ham pgtap trong public ma anon/authenticated EXECUTE duoc
-- Day la ly do chinh de khuyen nghi chuyen pgtap sang schema rieng.
-- ----------------------------------------------------------------------------
select
    count(*)                                                              as so_ham_pgtap_trong_public,
    count(*) filter (where has_function_privilege('anon',          p.oid, 'EXECUTE')) as anon_exec,
    count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE')) as authenticated_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join pg_depend d on d.objid = p.oid and d.deptype = 'e'
join pg_extension e on e.oid = d.refobjid
where n.nspname = 'public'
  and e.extname = 'pgtap';


-- ----------------------------------------------------------------------------
-- [12] Trigger tren 9 bang trong yeu (dinh nghia day du tu pg_get_triggerdef)
-- Bang: GIU_CHO, GHE, KHU_VUC, QUY_TAC_GIA, DE_XUAT_GIA, CAU_HINH_SU_KIEN,
--       NHAT_KY_GIA, NHAT_KY_DINH_GIA, NHAT_KY_CAU_HINH_MUA_VE
-- ----------------------------------------------------------------------------
select
    c.relname                        as ten_bang,
    t.tgname                         as ten_trigger,
    pg_get_triggerdef(t.oid)         as dinh_nghia
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and not t.tgisinternal
  and c.relname in ('GIU_CHO', 'GHE', 'KHU_VUC', 'QUY_TAC_GIA', 'DE_XUAT_GIA',
                    'CAU_HINH_SU_KIEN', 'NHAT_KY_GIA', 'NHAT_KY_DINH_GIA',
                    'NHAT_KY_CAU_HINH_MUA_VE')
order by c.relname, t.tgname;


-- ----------------------------------------------------------------------------
-- [13] Tong so trigger (khong tinh trigger he thong) tren toan bo public
-- Ky vong: 21
-- ----------------------------------------------------------------------------
select count(*) as tong_trigger_public
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and not t.tgisinternal;


-- ----------------------------------------------------------------------------
-- [14] Danh sach trigger theo bang (de doi chieu muc [12]/[13])
-- ----------------------------------------------------------------------------
select
    c.relname || ' | ' || t.tgname as bang_va_trigger
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and not t.tgisinternal
order by c.relname, t.tgname;


-- ----------------------------------------------------------------------------
-- [15] pg_cron: jobid | jobname | schedule | active | lenh thuc thi
-- Ky vong: 2 job (10 giay va moi phut)
-- ----------------------------------------------------------------------------
select
    jobid,
    jobname,
    schedule,
    active,
    command
from cron.job
order by jobid;


-- ----------------------------------------------------------------------------
-- [16] pg_cron: 6 lan chay gan nhat (bang chung job that su chay thanh cong)
-- ----------------------------------------------------------------------------
select
    j.jobname,
    d.status,
    d.start_time,
    d.end_time,
    d.return_message
from cron.job j
left join cron.job_run_details d on d.jobid = j.jobid
order by d.start_time desc nulls last
limit 6;


-- ----------------------------------------------------------------------------
-- [17] Extension dang cai + schema chua object cua extension
-- Ky vong: 8 extension; pgtap va pg_net cung tro vao schema public
-- ----------------------------------------------------------------------------
select
    e.extname                  as extension,
    e.extversion               as phien_ban,
    n.nspname                  as schema_cai_dat
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
order by e.extname;


-- ----------------------------------------------------------------------------
-- [18] Vi tri ham cua pg_net: extnamespace la public nhung ham nam o schema net
-- Giai thich vi sao public khong bi tinh them ham cua pg_net.
-- ----------------------------------------------------------------------------
select
    n.nspname || ' | ' || p.proname as schema_va_ham_pg_net
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join pg_depend d on d.objid = p.oid and d.deptype = 'e'
join pg_extension e on e.oid = d.refobjid
where e.extname = 'pg_net'
order by n.nspname, p.proname;


-- ----------------------------------------------------------------------------
-- [19] Danh sach schema (khong tinh schema he thong)
-- ----------------------------------------------------------------------------
select string_agg(n.nspname, ', ' order by n.nspname) as danh_sach_schema
from pg_namespace n
where n.nspname not like 'pg_%'
  and n.nspname <> 'information_schema';


-- ----------------------------------------------------------------------------
-- [20] Migration da ap tren remote: tong so + version moi nhat
-- Ky vong: 62 migration, version moi nhat 20261208150000
-- ----------------------------------------------------------------------------
select
    count(*)      as so_migration_da_ap,
    max(version)  as version_moi_nhat
from supabase_migrations.schema_migrations;


-- ----------------------------------------------------------------------------
-- [21] Quyen tren bang ha tang CAU_HINH_LICH_TINH_GIA
-- Ky vong: anon/authenticated KHONG doc/ghi duoc (da REVOKE)
-- ----------------------------------------------------------------------------
select
    has_table_privilege('anon',          'public."CAU_HINH_LICH_TINH_GIA"', 'SELECT') as anon_select,
    has_table_privilege('authenticated', 'public."CAU_HINH_LICH_TINH_GIA"', 'SELECT') as authenticated_select,
    has_table_privilege('anon',          'public."CAU_HINH_LICH_TINH_GIA"', 'INSERT') as anon_insert,
    has_table_privilege('authenticated', 'public."CAU_HINH_LICH_TINH_GIA"', 'INSERT') as authenticated_insert;


-- ----------------------------------------------------------------------------
-- [22] Cac bang public bat RLS nhung KHONG co policy nao (deny-all co chu y)
-- Khong bat buoc phai rong; chi ghi nhan de doi chieu thiet ke.
-- ----------------------------------------------------------------------------
select
    c.relname as bang_bat_rls_khong_co_policy
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relrowsecurity
  and not exists (select 1 from pg_policy pol where pol.polrelid = c.oid)
order by c.relname;

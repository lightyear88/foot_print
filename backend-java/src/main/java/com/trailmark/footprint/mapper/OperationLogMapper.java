package com.trailmark.footprint.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.trailmark.footprint.entity.OperationLog;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface OperationLogMapper extends BaseMapper<OperationLog> {
}

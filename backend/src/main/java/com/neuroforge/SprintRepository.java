package com.neuroforge;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface SprintRepository extends JpaRepository<Sprint,Long> {
 List<Sprint> findByWorkspaceIdAndProjectIdOrderByStartDateDesc(Long workspaceId,Long projectId);
}
